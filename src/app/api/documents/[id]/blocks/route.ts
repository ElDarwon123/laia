import { NextResponse } from 'next/server';
import { getDb, syncDocumentCards } from '@/lib/db';

type RouteContext = { params: Promise<{ id: string }> };

interface IncomingBlock {
  id: string;
  parentId: string | null;
  position: number;
  content: string;
  collapsed: boolean;
}

export async function PUT(request: Request, context: RouteContext) {
  try {
    const { id: documentId } = await context.params;
    const body = (await request.json()) as { blocks?: IncomingBlock[] };
    const blocks = body.blocks;

    if (!Array.isArray(blocks)) {
      return NextResponse.json(
        { error: 'Se esperaba un arreglo de bloques' },
        { status: 400 }
      );
    }

    const db = await getDb();
    const docExists = await db.execute({
      sql: 'SELECT id FROM documents WHERE id = ?',
      args: [documentId],
    });
    if (docExists.rows.length === 0) {
      return NextResponse.json(
        { error: 'Documento no encontrado' },
        { status: 404 }
      );
    }

    const now = new Date().toISOString();
    const existingRes = await db.execute({
      sql: 'SELECT id FROM blocks WHERE document_id = ?',
      args: [documentId],
    });
    const existingIds = new Set(existingRes.rows.map((r) => String(r.id)));
    const incomingIds = new Set(blocks.map((b) => b.id));

    const statements: Array<{
      sql: string;
      args: (string | number | null)[];
    }> = [];

    for (const existingId of existingIds) {
      if (!incomingIds.has(existingId)) {
        statements.push({
          sql: 'DELETE FROM blocks WHERE id = ? AND document_id = ?',
          args: [existingId, documentId],
        });
      }
    }

    for (const b of blocks) {
      statements.push({
        sql: `
          INSERT INTO blocks (id, document_id, parent_id, position, content, collapsed, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            parent_id = excluded.parent_id,
            position = excluded.position,
            content = excluded.content,
            collapsed = excluded.collapsed,
            updated_at = excluded.updated_at
        `,
        args: [
          b.id,
          documentId,
          b.parentId,
          b.position,
          b.content,
          b.collapsed ? 1 : 0,
          now,
          now,
        ],
      });
    }

    statements.push({
      sql: 'UPDATE documents SET updated_at = ? WHERE id = ?',
      args: [now, documentId],
    });

    await db.batch(statements, 'write');
    await syncDocumentCards(db, documentId);

    const countsRes = await db.execute({
      sql: `
        SELECT
          COUNT(*) as card_count,
          SUM(CASE WHEN due_at <= ? THEN 1 ELSE 0 END) as due_count
        FROM cards
        WHERE document_id = ?
      `,
      args: [now, documentId],
    });
    const counts = countsRes.rows[0];

    return NextResponse.json({
      saved: true,
      cardCount: Number(counts?.card_count ?? 0),
      dueCount: Number(counts?.due_count ?? 0),
    });
  } catch (error) {
    console.error('PUT /api/documents/[id]/blocks error:', error);
    return NextResponse.json(
      { error: 'Error al guardar los bloques' },
      { status: 500 }
    );
  }
}
