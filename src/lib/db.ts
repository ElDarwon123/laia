import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createClient, type Client } from '@libsql/client';
import { parseBlockFlashcards } from './parser';
import type {
  BlockRecord,
  CardRecord,
  CardType,
  DashboardStats,
  DocumentRecord,
} from './types';

let clientInstance: Client | null = null;
let initPromise: Promise<Client> | null = null;

function createLibsqlClient(): Client {
  if (process.env.TURSO_DATABASE_URL) {
    return createClient({
      url: process.env.TURSO_DATABASE_URL,
      authToken: process.env.TURSO_AUTH_TOKEN,
    });
  }

  if (process.env.VERCEL) {
    return createClient({ url: 'file:/tmp/laia.db' });
  }

  const dataDir = path.join(process.cwd(), 'data');
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  return createClient({ url: 'file:data/laia.db' });
}

export async function getDb(): Promise<Client> {
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const db = clientInstance ?? createLibsqlClient();
    clientInstance = db;

    await db.executeMultiple(`
      PRAGMA foreign_keys = ON;

      CREATE TABLE IF NOT EXISTS documents (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS blocks (
        id TEXT PRIMARY KEY,
        document_id TEXT NOT NULL,
        parent_id TEXT,
        position INTEGER NOT NULL,
        content TEXT NOT NULL,
        collapsed INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS cards (
        id TEXT PRIMARY KEY,
        block_id TEXT NOT NULL,
        document_id TEXT NOT NULL,
        card_key TEXT NOT NULL,
        card_type TEXT NOT NULL,
        front TEXT NOT NULL,
        back TEXT NOT NULL,
        context_path TEXT NOT NULL,
        ease_factor REAL NOT NULL DEFAULT 2.5,
        interval_days INTEGER NOT NULL DEFAULT 0,
        repetitions INTEGER NOT NULL DEFAULT 0,
        due_at TEXT NOT NULL,
        last_reviewed_at TEXT,
        created_at TEXT NOT NULL,
        FOREIGN KEY (block_id) REFERENCES blocks(id) ON DELETE CASCADE,
        FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS review_logs (
        id TEXT PRIMARY KEY,
        card_id TEXT NOT NULL,
        rating INTEGER NOT NULL,
        reviewed_at TEXT NOT NULL
      );
    `);

    await seedInitialData(db);
    return db;
  })();

  return initPromise;
}

async function seedInitialData(db: Client): Promise<void> {
  const countRes = await db.execute('SELECT COUNT(*) as cnt FROM documents');
  const cnt = Number(countRes.rows[0]?.cnt ?? 0);
  if (cnt > 0) return;

  const now = new Date().toISOString();
  const docId = crypto.randomUUID();

  await db.execute({
    sql: 'INSERT INTO documents (id, title, created_at, updated_at) VALUES (?, ?, ?, ?)',
    args: [docId, 'Fundamentos de Biología Celular', now, now],
  });

  const b1 = crypto.randomUUID();
  const b2 = crypto.randomUUID();
  const b3 = crypto.randomUUID();
  const b4 = crypto.randomUUID();
  const b5 = crypto.randomUUID();
  const b6 = crypto.randomUUID();

  const initialBlocks: Array<{
    id: string;
    parentId: string | null;
    position: number;
    content: string;
  }> = [
    {
      id: b1,
      parentId: null,
      position: 0,
      content: 'La Célula Eucariota',
    },
    {
      id: b2,
      parentId: b1,
      position: 0,
      content:
        'Mitocondria :: Central energética que produce ATP mediante respiración celular',
    },
    {
      id: b3,
      parentId: b1,
      position: 1,
      content:
        'Función del aparato de Golgi >> Empaquetar y distribuir proteínas hacia su destino final',
    },
    {
      id: b4,
      parentId: b1,
      position: 2,
      content:
        'El ADN eucariota se almacena dentro del {{núcleo celular}} protegido por una doble membrana.',
    },
    {
      id: b5,
      parentId: null,
      position: 1,
      content: 'Atajos de Laia para crear tarjetas',
    },
    {
      id: b6,
      parentId: b5,
      position: 0,
      content:
        'Usa :: para tarjeta bidireccional, >> para una dirección y {{texto}} para ocultar palabras',
    },
  ];

  await db.batch(
    initialBlocks.map((blk) => ({
      sql: 'INSERT INTO blocks (id, document_id, parent_id, position, content, collapsed, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 0, ?, ?)',
      args: [blk.id, docId, blk.parentId, blk.position, blk.content, now, now],
    })),
    'write'
  );

  await syncDocumentCards(db, docId);
}

/**
 * Rebuilds the context path (e.g. "Document > Parent > Subparent") for each block
 * and syncs flashcards while preserving SM-2 state for matching (blockId, cardKey).
 */
export async function syncDocumentCards(
  db: Client,
  documentId: string
): Promise<void> {
  const docRes = await db.execute({
    sql: 'SELECT id, title FROM documents WHERE id = ?',
    args: [documentId],
  });
  const doc = docRes.rows[0] as unknown as
    | { id: string; title: string }
    | undefined;
  if (!doc) return;

  const blocksRes = await db.execute({
    sql: 'SELECT id, parent_id, content FROM blocks WHERE document_id = ?',
    args: [documentId],
  });
  const blocks = blocksRes.rows.map((r) => ({
    id: String(r.id),
    parent_id: r.parent_id ? String(r.parent_id) : null,
    content: String(r.content),
  }));

  const blockMap = new Map(blocks.map((b) => [b.id, b]));

  const buildContextPath = (blockId: string): string => {
    const parts: string[] = [];
    let current = blockMap.get(blockId);
    const visited = new Set<string>();
    while (current && current.parent_id && !visited.has(current.id)) {
      visited.add(current.id);
      const parent = blockMap.get(current.parent_id);
      if (parent) {
        const cleanParent = parent.content
          .replace(/\{\{([^{}]+)\}\}/g, '$1')
          .split(/::|>>|<</)[0]
          .trim();
        if (cleanParent) parts.unshift(cleanParent);
      }
      current = parent;
    }
    parts.unshift(String(doc.title));
    return parts.join(' > ');
  };

  const existingRes = await db.execute({
    sql: 'SELECT id, block_id, card_key FROM cards WHERE document_id = ?',
    args: [documentId],
  });
  const existingMap = new Map(
    existingRes.rows.map((c) => [
      `${String(c.block_id)}::${String(c.card_key)}`,
      String(c.id),
    ])
  );

  const seenKeys = new Set<string>();
  const now = new Date().toISOString();
  const statements: Array<{ sql: string; args: (string | number | null)[] }> =
    [];

  for (const blk of blocks) {
    const specs = parseBlockFlashcards(blk.content);
    if (specs.length === 0) continue;
    const contextPath = buildContextPath(blk.id);

    for (const spec of specs) {
      const composite = `${blk.id}::${spec.cardKey}`;
      seenKeys.add(composite);
      const existingId = existingMap.get(composite);

      if (existingId) {
        statements.push({
          sql: `UPDATE cards SET card_type = ?, front = ?, back = ?, context_path = ? WHERE id = ?`,
          args: [spec.cardType, spec.front, spec.back, contextPath, existingId],
        });
      } else {
        statements.push({
          sql: `INSERT INTO cards (
            id, block_id, document_id, card_key, card_type, front, back, context_path,
            ease_factor, interval_days, repetitions, due_at, last_reviewed_at, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 2.5, 0, 0, ?, NULL, ?)`,
          args: [
            crypto.randomUUID(),
            blk.id,
            documentId,
            spec.cardKey,
            spec.cardType,
            spec.front,
            spec.back,
            contextPath,
            now,
            now,
          ],
        });
      }
    }
  }

  for (const [composite, existingId] of existingMap.entries()) {
    if (!seenKeys.has(composite)) {
      statements.push({
        sql: 'DELETE FROM cards WHERE id = ?',
        args: [existingId],
      });
    }
  }

  if (statements.length > 0) {
    await db.batch(statements, 'write');
  }
}

export async function listDocumentsWithCounts(
  db: Client
): Promise<DocumentRecord[]> {
  const now = new Date().toISOString();
  const res = await db.execute({
    sql: `
      SELECT
        d.id,
        d.title,
        d.created_at,
        d.updated_at,
        COUNT(c.id) as card_count,
        SUM(CASE WHEN c.due_at <= ? THEN 1 ELSE 0 END) as due_count
      FROM documents d
      LEFT JOIN cards c ON c.document_id = d.id
      GROUP BY d.id
      ORDER BY d.updated_at DESC
    `,
    args: [now],
  });

  return res.rows.map((r) => ({
    id: String(r.id),
    title: String(r.title),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
    cardCount: Number(r.card_count ?? 0),
    dueCount: Number(r.due_count ?? 0),
  }));
}

export async function getDocumentBlocks(
  db: Client,
  documentId: string
): Promise<BlockRecord[]> {
  const res = await db.execute({
    sql: `
      SELECT id, document_id, parent_id, position, content, collapsed, created_at, updated_at
      FROM blocks
      WHERE document_id = ?
      ORDER BY position ASC, created_at ASC
    `,
    args: [documentId],
  });

  return res.rows.map((r) => ({
    id: String(r.id),
    documentId: String(r.document_id),
    parentId: r.parent_id ? String(r.parent_id) : null,
    position: Number(r.position),
    content: String(r.content),
    collapsed: Boolean(r.collapsed),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  }));
}

export async function getDueCards(
  db: Client,
  documentId?: string
): Promise<CardRecord[]> {
  const now = new Date().toISOString();
  const sql = `
    SELECT c.*, d.title as document_title
    FROM cards c
    JOIN documents d ON d.id = c.document_id
    WHERE c.due_at <= ?
    ${documentId ? 'AND c.document_id = ?' : ''}
    ORDER BY c.due_at ASC
  `;
  const res = await db.execute({
    sql,
    args: documentId ? [now, documentId] : [now],
  });

  return res.rows.map((r) => ({
    id: String(r.id),
    blockId: String(r.block_id),
    documentId: String(r.document_id),
    documentTitle: String(r.document_title),
    cardKey: String(r.card_key),
    cardType: String(r.card_type) as CardType,
    front: String(r.front),
    back: String(r.back),
    contextPath: String(r.context_path),
    easeFactor: Number(r.ease_factor),
    intervalDays: Number(r.interval_days),
    repetitions: Number(r.repetitions),
    dueAt: String(r.due_at),
    lastReviewedAt: r.last_reviewed_at ? String(r.last_reviewed_at) : null,
    createdAt: String(r.created_at),
  }));
}

export async function getDashboardStats(db: Client): Promise<DashboardStats> {
  const now = new Date();
  const nowIso = now.toISOString();
  const todayStr = nowIso.slice(0, 10);

  const totalsRes = await db.execute({
    sql: `
      SELECT
        COUNT(*) as total_cards,
        SUM(CASE WHEN due_at <= ? THEN 1 ELSE 0 END) as due_today,
        SUM(CASE WHEN repetitions >= 3 AND interval_days >= 6 THEN 1 ELSE 0 END) as mastered_cards
      FROM cards
    `,
    args: [nowIso],
  });
  const totals = totalsRes.rows[0];

  const reviewedTodayRes = await db.execute({
    sql: `SELECT COUNT(*) as cnt FROM review_logs WHERE substr(reviewed_at, 1, 10) = ?`,
    args: [todayStr],
  });
  const reviewedToday = Number(reviewedTodayRes.rows[0]?.cnt ?? 0);

  // Query recent logs once and aggregate in memory for speed on Turso
  const logsRes = await db.execute({
    sql: `SELECT substr(reviewed_at, 1, 10) as day, COUNT(*) as cnt FROM review_logs GROUP BY day`,
    args: [],
  });
  const countsByDay = new Map<string, number>();
  for (const row of logsRes.rows) {
    countsByDay.set(String(row.day), Number(row.cnt ?? 0));
  }

  const dayNames = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
  const weeklyActivity = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    const isoDate = d.toISOString().slice(0, 10);
    weeklyActivity.push({
      date: isoDate,
      label: dayNames[d.getDay()],
      count: countsByDay.get(isoDate) ?? 0,
    });
  }

  let streakDays = 0;
  for (let i = 0; i < 365; i++) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    const isoDate = d.toISOString().slice(0, 10);
    if ((countsByDay.get(isoDate) ?? 0) > 0) {
      streakDays++;
    } else if (i > 0) {
      break;
    }
  }

  const decksRes = await db.execute({
    sql: `
      SELECT
        d.id as document_id,
        d.title,
        COUNT(c.id) as total_cards,
        SUM(CASE WHEN c.due_at <= ? THEN 1 ELSE 0 END) as due_cards,
        SUM(CASE WHEN c.repetitions >= 3 AND c.interval_days >= 6 THEN 1 ELSE 0 END) as mastered_cards
      FROM documents d
      LEFT JOIN cards c ON c.document_id = d.id
      GROUP BY d.id
      ORDER BY due_cards DESC, total_cards DESC
    `,
    args: [nowIso],
  });

  return {
    totalCards: Number(totals?.total_cards ?? 0),
    dueToday: Number(totals?.due_today ?? 0),
    reviewedToday,
    masteredCards: Number(totals?.mastered_cards ?? 0),
    streakDays,
    weeklyActivity,
    decks: decksRes.rows.map((d) => ({
      documentId: String(d.document_id),
      title: String(d.title),
      totalCards: Number(d.total_cards ?? 0),
      dueCards: Number(d.due_cards ?? 0),
      masteredCards: Number(d.mastered_cards ?? 0),
    })),
  };
}
