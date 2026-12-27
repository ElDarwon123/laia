import { NextResponse } from 'next/server';
import { getDb, getDueCards } from '@/lib/db';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const documentId = searchParams.get('documentId') || undefined;
    const db = await getDb();
    const cards = await getDueCards(db, documentId);
    return NextResponse.json({ cards });
  } catch (error) {
    console.error('GET /api/cards/due error:', error);
    return NextResponse.json(
      { error: 'Error al obtener tarjetas pendientes' },
      { status: 500 }
    );
  }
}
