import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { getDb, syncDocumentCards } from '@/lib/db';

interface CommitBlock {
  id: string;
  parentId: string | null;
  position: number;
  content: string;
  collapsed: boolean;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      title?: string;
      blocks?: CommitBlock[];
    };

    const title = body.title?.trim() || 'Apunte importado';
    const blocks = Array.isArray(body.blocks) ? body.blocks : [];
    if (blocks.length === 0) {
      return NextResponse.json(
        { error: 'No hay bloques para importar' },
        { status: 400 }
      );
    }

    const db = await getDb();
    const now = new Date().toISOString();
    const docId = crypto.randomUUID();

    const statements: Array<{
      sql: string;
      args: (string | number | null)[];
    }> = [
      {
        sql: 'INSERT INTO documents (id, title, created_at, updated_at) VALUES (?, ?, ?, ?)',
        args: [docId, title, now, now],
      },
      ...blocks.map((blk) => ({
        sql: 'INSERT INTO blocks (id, document_id, parent_id, position, content, collapsed, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        args: [
          blk.id,
          docId,
          blk.parentId,
          blk.position,
          blk.content,
          blk.collapsed ? 1 : 0,
          now,
          now,
        ],
      })),
    ];

    await db.batch(statements, 'write');
    await syncDocumentCards(db, docId);

    const countsRes = await db.execute({
      sql: `
        SELECT
          COUNT(*) as card_count,
          SUM(CASE WHEN due_at <= ? THEN 1 ELSE 0 END) as due_count
        FROM cards
        WHERE document_id = ?
      `,
      args: [now, docId],
    });
    const counts = countsRes.rows[0];

    const fullBlocks = blocks.map((blk) => ({
      ...blk,
      documentId: docId,
      createdAt: now,
      updatedAt: now,
    }));

    return NextResponse.json(
      {
        document: {
          id: docId,
          title,
          createdAt: now,
          updatedAt: now,
          cardCount: Number(counts?.card_count ?? 0),
          dueCount: Number(counts?.due_count ?? 0),
        },
        blocks: fullBlocks,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('POST /api/import/commit error:', error);
    return NextResponse.json(
      { error: 'Error al guardar el apunte importado' },
      { status: 500 }
    );
  }
}
