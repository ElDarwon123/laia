import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { computeSm2 } from '@/lib/parser';
import type { Rating } from '@/lib/types';

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const body = (await request.json()) as { rating?: number };
    const rating = body.rating as Rating | undefined;

    if (!rating || ![1, 2, 3, 4].includes(rating)) {
      return NextResponse.json(
        { error: 'Calificación inválida (debe ser 1, 2, 3 o 4)' },
        { status: 400 }
      );
    }

    const db = await getDb();
    const cardRes = await db.execute({
      sql: 'SELECT id, ease_factor, interval_days, repetitions FROM cards WHERE id = ?',
      args: [id],
    });
    const card = cardRes.rows[0];

    if (!card) {
      return NextResponse.json(
        { error: 'Tarjeta no encontrada' },
        { status: 404 }
      );
    }

    const now = new Date();
    const next = computeSm2(
      {
        easeFactor: Number(card.ease_factor),
        intervalDays: Number(card.interval_days),
        repetitions: Number(card.repetitions),
      },
      rating,
      now
    );

    const nowIso = now.toISOString();

    await db.batch(
      [
        {
          sql: `UPDATE cards SET ease_factor = ?, interval_days = ?, repetitions = ?, due_at = ?, last_reviewed_at = ? WHERE id = ?`,
          args: [
            next.easeFactor,
            next.intervalDays,
            next.repetitions,
            next.dueAt,
            nowIso,
            id,
          ],
        },
        {
          sql: 'INSERT INTO review_logs (id, card_id, rating, reviewed_at) VALUES (?, ?, ?, ?)',
          args: [crypto.randomUUID(), id, rating, nowIso],
        },
      ],
      'write'
    );

    return NextResponse.json({
      id,
      ...next,
      lastReviewedAt: nowIso,
    });
  } catch (error) {
    console.error('POST /api/cards/[id]/review error:', error);
    return NextResponse.json(
      { error: 'Error al registrar repaso' },
      { status: 500 }
    );
  }
}
