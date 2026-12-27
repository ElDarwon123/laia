import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { extractText } from 'unpdf';
import { getDb, syncDocumentCards } from '@/lib/db';
import { parseStructuredPdfText } from '@/lib/pdf-parser';

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const file = formData.get('file');

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: 'Debes adjuntar un archivo PDF' },
        { status: 400 }
      );
    }

    if (!file.name.toLowerCase().endsWith('.pdf')) {
      return NextResponse.json(
        { error: 'El archivo debe tener extensión .pdf' },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const uint8 = new Uint8Array(arrayBuffer);
    const { text } = await extractText(uint8, { mergePages: false });
    const pages = Array.isArray(text) ? text : [String(text ?? '')];

    const fallbackTitle = file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ');
    const parsed = parseStructuredPdfText(pages, fallbackTitle);

    const db = await getDb();
    const now = new Date().toISOString();
    const docId = crypto.randomUUID();

    const statements: Array<{
      sql: string;
      args: (string | number | null)[];
    }> = [
      {
        sql: 'INSERT INTO documents (id, title, created_at, updated_at) VALUES (?, ?, ?, ?)',
        args: [docId, parsed.title, now, now],
      },
      ...parsed.blocks.map((blk) => ({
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

    const fullBlocks = parsed.blocks.map((blk) => ({
      ...blk,
      documentId: docId,
      createdAt: now,
      updatedAt: now,
    }));

    return NextResponse.json(
      {
        document: {
          id: docId,
          title: parsed.title,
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
    console.error('POST /api/import-pdf error:', error);
    return NextResponse.json(
      { error: 'No se pudo procesar el PDF' },
      { status: 500 }
    );
  }
}
