import { NextResponse } from 'next/server';
import { getDashboardStats, getDb } from '@/lib/db';

export async function GET() {
  try {
    const db = await getDb();
    const stats = await getDashboardStats(db);
    return NextResponse.json(stats);
  } catch (error) {
    console.error('GET /api/dashboard error:', error);
    return NextResponse.json(
      { error: 'Error al cargar las estadísticas' },
      { status: 500 }
    );
  }
}
