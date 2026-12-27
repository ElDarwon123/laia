'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Eye,
  Layers,
  Loader2,
  RotateCcw,
} from 'lucide-react';
import { previewIntervals } from '@/lib/parser';
import type { CardRecord, CardType, Rating } from '@/lib/types';

interface StudySessionProps {
  documentId?: string;
  onExit: () => void;
  onCompletedReview: () => void;
}

const CARD_TYPE_LABELS: Record<CardType, string> = {
  'bi-fwd': 'Bidireccional (A → B)',
  'bi-bwd': 'Bidireccional (B → A)',
  fwd: 'Directa',
  bwd: 'Inversa',
  cloze: 'Cloze',
};

export default function StudySession({
  documentId,
  onExit,
  onCompletedReview,
}: StudySessionProps) {
  const [queue, setQueue] = useState<CardRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [revealed, setRevealed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [reviewedCount, setReviewedCount] = useState(0);

  const fetchDueCards = useCallback(async () => {
    setLoading(true);
    try {
      const url = documentId
        ? `/api/cards/due?documentId=${encodeURIComponent(documentId)}`
        : '/api/cards/due';
      const res = await fetch(url);
      if (res.ok) {
        const data = (await res.json()) as { cards: CardRecord[] };
        setQueue(data.cards);
      }
    } finally {
      setLoading(false);
    }
  }, [documentId]);

  useEffect(() => {
    let cancelled = false;
    const url = documentId
      ? `/api/cards/due?documentId=${encodeURIComponent(documentId)}`
      : '/api/cards/due';
    fetch(url)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { cards: CardRecord[] } | null) => {
        if (!cancelled && data) {
          setQueue(data.cards);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [documentId]);

  const currentCard = queue[0] ?? null;

  const intervals = useMemo(() => {
    if (!currentCard) return null;
    return previewIntervals(currentCard);
  }, [currentCard]);

  const handleRate = useCallback(
    async (rating: Rating) => {
      if (!currentCard || submitting) return;
      setSubmitting(true);
      try {
        const res = await fetch(`/api/cards/${currentCard.id}/review`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ rating }),
        });
        if (res.ok) {
          setReviewedCount((c) => c + 1);
          setRevealed(false);
          if (rating === 1) {
            setQueue((prev) => [...prev.slice(1), prev[0]]);
          } else {
            setQueue((prev) => prev.slice(1));
          }
          onCompletedReview();
        }
      } finally {
        setSubmitting(false);
      }
    },
    [currentCard, onCompletedReview, submitting]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!currentCard) return;
      if (e.code === 'Space' && !revealed) {
        e.preventDefault();
        setRevealed(true);
      } else if (revealed && ['1', '2', '3', '4'].includes(e.key)) {
        e.preventDefault();
        void handleRate(Number(e.key) as Rating);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [currentCard, handleRate, revealed]);

  if (loading) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-6 gap-3 text-black">
        <Loader2 className="w-6 h-6 animate-spin text-black" />
        <p className="text-sm font-bold uppercase tracking-[0.032em]">
          Cargando tarjetas pendientes...
        </p>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[#dceeff]">
      {/* Top Bar with Return Path */}
      <header className="px-4 sm:px-6 py-3 bg-white border-b border-black md:rounded-t-[30px] md:border flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onExit}
          className="min-h-[44px] px-4 rounded-full border border-black bg-white hover:bg-[#e9e9e9] text-xs font-bold tracking-[0.032em] uppercase text-black inline-flex items-center gap-1.5"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Volver</span>
        </button>

        <div className="px-3.5 py-1.5 rounded-full border border-black bg-[#ffd731] text-xs font-bold tracking-[0.032em] uppercase text-black inline-flex items-center gap-1.5">
          <Layers className="w-4 h-4" />
          <span>
            {queue.length > 0
              ? `${queue.length} restante${queue.length === 1 ? '' : 's'}`
              : 'Completada'}
          </span>
        </div>

        <div className="px-3 py-1.5 rounded-full border border-black bg-[#e9ccff] text-xs font-bold tracking-[0.032em] uppercase text-black">
          Repasadas: {reviewedCount}
        </div>
      </header>

      {/* Smooth Session Progress Bar */}
      {(queue.length > 0 || reviewedCount > 0) && (
        <div className="w-full h-2.5 bg-white border-b border-black overflow-hidden">
          <div
            style={{
              width: `${Math.round(
                (reviewedCount / Math.max(1, reviewedCount + queue.length)) * 100
              )}%`,
            }}
            className="h-full bg-[#55db9c] border-r border-black transition-all duration-300 ease-out"
          />
        </div>
      )}

      {/* Main Study Area */}
      {!currentCard ? (
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center max-w-md mx-auto space-y-5">
          <div className="w-16 h-16 rounded-[20px] border border-black bg-[#55db9c] text-black flex items-center justify-center -rotate-3">
            <Check className="w-8 h-8" />
          </div>
          <h2 className="font-display text-4xl leading-[0.85] text-black uppercase">
            SESIÓN LISTA
          </h2>
          <p className="text-[15px] font-medium text-black leading-[1.39]">
            {reviewedCount > 0
              ? `Has repasado ${reviewedCount} tarjeta${reviewedCount === 1 ? '' : 's'}. Tus intervalos SM-2 se han guardado.`
              : 'No hay tarjetas pendientes por ahora en este mazo.'}
          </p>
          <div className="flex flex-col sm:flex-row gap-2.5 w-full pt-2">
            <button
              type="button"
              onClick={onExit}
              className="min-h-[48px] flex-1 px-5 rounded-full border border-black bg-black text-white text-xs font-bold tracking-[0.032em] uppercase"
            >
              Ir a Dashcards
            </button>
            <button
              type="button"
              onClick={() => void fetchDueCards()}
              className="min-h-[48px] px-5 rounded-full border border-black bg-white text-black text-xs font-bold tracking-[0.032em] uppercase inline-flex items-center justify-center gap-1.5"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Comprobar</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="flex-1 flex flex-col justify-between max-w-2xl w-full mx-auto px-4 sm:px-6 py-5 pb-24 md:pb-8 gap-5">
          {/* Card Surface */}
          <div className="flex-1 flex flex-col justify-center">
            <div
              key={currentCard.id}
              className="animate-laia-pop rounded-[30px] border border-black bg-white p-6 sm:p-8 space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="px-3 py-1 rounded-full border border-black bg-[#e9ccff] text-xs font-bold text-black leading-relaxed">
                  {currentCard.contextPath}
                </span>
                <span className="px-3 py-1 rounded-full border border-black bg-[#5c4ade] text-white text-xs font-bold uppercase tracking-[0.032em]">
                  {CARD_TYPE_LABELS[currentCard.cardType]}
                </span>
              </div>

              <div className="text-xl sm:text-2xl font-bold text-black leading-relaxed tracking-[-0.01em]">
                {currentCard.front.split('[...]').map((part, idx, arr) => (
                  <React.Fragment key={idx}>
                    {part}
                    {idx < arr.length - 1 && (
                      <span className="inline-block px-3 py-0.5 mx-1 rounded-[16px] border border-black bg-[#ffd731] text-black font-bold">
                        {revealed ? currentCard.back : '...'}
                      </span>
                    )}
                  </React.Fragment>
                ))}
              </div>

              {revealed && (
                <div className="animate-laia-enter pt-5 border-t border-black space-y-2">
                  <span className="inline-block px-2.5 py-0.5 rounded-full border border-black bg-[#55db9c] text-[11px] font-bold uppercase tracking-[0.032em] text-black">
                    Respuesta
                  </span>
                  <p className="text-lg sm:text-xl font-bold text-black leading-relaxed">
                    {currentCard.back}
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Thumb-Zone Action Controls */}
          <div className="shrink-0">
            {!revealed ? (
              <button
                type="button"
                onClick={() => setRevealed(true)}
                className="w-full min-h-[52px] rounded-full border border-black bg-black text-white text-sm font-bold tracking-[0.032em] uppercase inline-flex items-center justify-center gap-2"
              >
                <Eye className="w-5 h-5" />
                <span>Mostrar respuesta</span>
              </button>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleRate(1)}
                  className="min-h-[52px] px-3 py-2 rounded-full border border-black bg-[#fb4903] text-white flex flex-col items-center justify-center"
                >
                  <span className="text-xs font-bold uppercase tracking-[0.032em]">
                    Otra vez
                  </span>
                  <span className="text-[11px] font-bold">
                    {intervals?.[1] ?? '10m'}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleRate(2)}
                  className="min-h-[52px] px-3 py-2 rounded-full border border-black bg-[#ffd731] text-black flex flex-col items-center justify-center"
                >
                  <span className="text-xs font-bold uppercase tracking-[0.032em]">
                    Difícil
                  </span>
                  <span className="text-[11px] font-bold">
                    {intervals?.[2] ?? '1d'}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleRate(3)}
                  className="min-h-[52px] px-3 py-2 rounded-full border border-black bg-[#e9ccff] text-black flex flex-col items-center justify-center"
                >
                  <span className="text-xs font-bold uppercase tracking-[0.032em]">
                    Bien
                  </span>
                  <span className="text-[11px] font-bold">
                    {intervals?.[3] ?? '1d'}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleRate(4)}
                  className="min-h-[52px] px-3 py-2 rounded-full border border-black bg-[#55db9c] text-black flex flex-col items-center justify-center"
                >
                  <span className="text-xs font-bold uppercase tracking-[0.032em]">
                    Fácil
                  </span>
                  <span className="text-[11px] font-bold">
                    {intervals?.[4] ?? '4d'}
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
