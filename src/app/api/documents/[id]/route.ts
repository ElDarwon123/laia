import { NextResponse } from 'next/server';
import { getDb, getDocumentBlocks, syncDocumentCards } from '@/lib/db';

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const db = await getDb();
    const docRes = await db.execute({
      sql: 'SELECT id, title, created_at, updated_at FROM documents WHERE id = ?',
      args: [id],
    });
    const doc = docRes.rows[0];

    if (!doc) {
      return NextResponse.json(
        { error: 'Documento no encontrado' },
        { status: 404 }
      );
    }

    const blocks = await getDocumentBlocks(db, id);
    return NextResponse.json({
      document: {
        id: String(doc.id),
        title: String(doc.title),
        createdAt: String(doc.created_at),
        updatedAt: String(doc.updated_at),
      },
      blocks,
    });
  } catch (error) {
    console.error('GET /api/documents/[id] error:', error);
    return NextResponse.json(
      { error: 'Error al obtener el documento' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const body = (await request.json()) as { title?: string };
    const title = body.title?.trim();
    if (!title) {
      return NextResponse.json(
        { error: 'El título no puede estar vacío' },
        { status: 400 }
      );
    }

    const db = await getDb();
    const now = new Date().toISOString();
    const result = await db.execute({
      sql: 'UPDATE documents SET title = ?, updated_at = ? WHERE id = ?',
      args: [title, now, id],
    });

    if (result.rowsAffected === 0) {
      return NextResponse.json(
        { error: 'Documento no encontrado' },
        { status: 404 }
      );
    }

    await syncDocumentCards(db, id);

    return NextResponse.json({ id, title, updatedAt: now });
  } catch (error) {
    console.error('PATCH /api/documents/[id] error:', error);
    return NextResponse.json(
      { error: 'Error al actualizar el documento' },
      { status: 500 }
    );
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const db = await getDb();
    const result = await db.execute({
      sql: 'DELETE FROM documents WHERE id = ?',
      args: [id],
    });
    if (result.rowsAffected === 0) {
      return NextResponse.json(
        { error: 'Documento no encontrado' },
        { status: 404 }
      );
    }
    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error('DELETE /api/documents/[id] error:', error);
    return NextResponse.json(
      { error: 'Error al eliminar el documento' },
      { status: 500 }
    );
  }
}
