import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { getDb, listDocumentsWithCounts } from '@/lib/db';

export async function GET() {
  try {
    const db = await getDb();
    const documents = await listDocumentsWithCounts(db);
    return NextResponse.json({ documents });
  } catch (error) {
    console.error('GET /api/documents error:', error);
    return NextResponse.json(
      { error: 'Error al cargar los documentos' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      title?: string;
    };
    const title = body.title?.trim() || 'Nuevo apunte';
    const db = await getDb();
    const now = new Date().toISOString();
    const docId = crypto.randomUUID();
    const rootBlockId = crypto.randomUUID();

    await db.batch(
      [
        {
          sql: 'INSERT INTO documents (id, title, created_at, updated_at) VALUES (?, ?, ?, ?)',
          args: [docId, title, now, now],
        },
        {
          sql: 'INSERT INTO blocks (id, document_id, parent_id, position, content, collapsed, created_at, updated_at) VALUES (?, ?, NULL, 0, ?, 0, ?, ?)',
          args: [rootBlockId, docId, '', now, now],
        },
      ],
      'write'
    );

    return NextResponse.json(
      {
        document: {
          id: docId,
          title,
          createdAt: now,
          updatedAt: now,
          cardCount: 0,
          dueCount: 0,
        },
        blocks: [
          {
            id: rootBlockId,
            documentId: docId,
            parentId: null,
            position: 0,
            content: '',
            collapsed: false,
            createdAt: now,
            updatedAt: now,
          },
        ],
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('POST /api/documents error:', error);
    return NextResponse.json(
      { error: 'Error al crear el documento' },
      { status: 500 }
    );
  }
}
