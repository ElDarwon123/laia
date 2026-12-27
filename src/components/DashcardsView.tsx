'use client';

import React from 'react';
import {
  BookOpen,
  Check,
  Clock,
  Flame,
  Layers,
  Play,
  TrendingUp,
} from 'lucide-react';
import type { DashboardStats } from '@/lib/types';

interface DashcardsViewProps {
  stats: DashboardStats;
  onStartStudy: (documentId?: string) => void;
  onOpenDocument: (documentId: string) => void;
}

export default function DashcardsView({
  stats,
  onStartStudy,
  onOpenDocument,
}: DashcardsViewProps) {
  const maxDayCount = Math.max(
    1,
    ...stats.weeklyActivity.map((d) => d.count)
  );

  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-6 pb-24 md:pb-8">
      {/* Hero Banner with Electric Blue Ribbon Motif & Floating Stickers */}
      <section className="relative overflow-hidden rounded-[30px] border border-black bg-[#ffffff] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6">
        {/* Decorative Electric Blue (#4da2ff) Tubular Ribbon SVG (non-interactive, flat color) */}
        <svg
          aria-hidden="true"
          viewBox="0 0 600 220"
          className="pointer-events-none absolute -right-12 -top-10 w-[340px] sm:w-[460px] h-auto opacity-90"
          fill="none"
        >
          <path
            d="M-20 175 C 90 20, 210 210, 320 70 C 410 -40, 500 180, 620 45"
            stroke="#000000"
            strokeWidth="44"
            strokeLinecap="round"
          />
          <path
            d="M-20 175 C 90 20, 210 210, 320 70 C 410 -40, 500 180, 620 45"
            stroke="#4da2ff"
            strokeWidth="40"
            strokeLinecap="round"
          />
        </svg>

        {/* Floating rotated stickers */}
        <div
          aria-hidden="true"
          className="hidden sm:flex absolute right-48 top-4 -rotate-6 px-3 py-1 rounded-[16px] border border-black bg-[#ffd731] text-black text-xs font-bold uppercase tracking-[0.032em]"
        >
          SM-2
        </div>
        <div
          aria-hidden="true"
          className="hidden sm:flex absolute right-12 bottom-4 rotate-3 px-3 py-1 rounded-[16px] border border-black bg-[#55db9c] text-black text-xs font-bold uppercase tracking-[0.032em]"
        >
          ACTIVE
        </div>

        <div className="relative z-10 space-y-2 max-w-xl">
          <span className="inline-flex items-center px-3 py-1 rounded-full border border-black bg-[#e9ccff] text-black text-[12px] font-bold uppercase tracking-[0.032em]">
            Dashcards
          </span>
          <h1 className="font-display text-4xl sm:text-6xl leading-[0.82] tracking-normal text-black uppercase">
            {stats.dueToday > 0
              ? `${stats.dueToday} PENDIENTE${stats.dueToday === 1 ? '' : 'S'}`
              : 'AL DÍA'}
          </h1>
          <p className="text-[15px] font-medium leading-[1.39] tracking-[-0.01em] text-black">
            {stats.dueToday > 0
              ? 'Repasa tus tarjetas programadas hoy para mantener tu curva de retención.'
              : 'Completaste todos tus repasos pendientes. Sigue escribiendo apuntes.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onStartStudy()}
          disabled={stats.dueToday === 0}
          className="relative z-10 min-h-[48px] px-6 rounded-full border border-black bg-black text-white text-xs font-bold tracking-[0.032em] uppercase inline-flex items-center justify-center gap-2 shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <Play className="w-4 h-4" />
          <span>Estudiar pendientes</span>
        </button>
      </section>

      {/* KPI Cards: 1 column on mobile, 2 on tablet, 4 on desktop */}
      <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-[20px] border border-black bg-white p-5 flex items-center justify-between sticker-interactive transition-transform duration-150">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.032em] text-black/70">
              Pendientes hoy
            </p>
            <p className="text-3xl font-bold text-black mt-1">
              {stats.dueToday}
            </p>
          </div>
          <div className="w-12 h-12 rounded-[16px] border border-black bg-[#fb4903] text-white flex items-center justify-center -rotate-3 hover:rotate-0 transition-transform duration-200">
            <Clock className="w-5 h-5" />
          </div>
        </div>

        <div className="rounded-[20px] border border-black bg-white p-5 flex items-center justify-between sticker-interactive transition-transform duration-150">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.032em] text-black/70">
              Repasadas hoy
            </p>
            <p className="text-3xl font-bold text-black mt-1">
              {stats.reviewedToday}
            </p>
          </div>
          <div className="w-12 h-12 rounded-[16px] border border-black bg-[#55db9c] text-black flex items-center justify-center rotate-3 hover:rotate-0 transition-transform duration-200">
            <Check className="w-5 h-5" />
          </div>
        </div>

        <div className="rounded-[20px] border border-black bg-white p-5 flex items-center justify-between sticker-interactive transition-transform duration-150">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.032em] text-black/70">
              Racha actual
            </p>
            <p className="text-3xl font-bold text-black mt-1">
              {stats.streakDays} {stats.streakDays === 1 ? 'día' : 'días'}
            </p>
          </div>
          <div className="w-12 h-12 rounded-[16px] border border-black bg-[#ffd731] text-black flex items-center justify-center -rotate-2 hover:rotate-0 transition-transform duration-200">
            <Flame className="w-5 h-5" />
          </div>
        </div>

        <div className="rounded-[20px] border border-black bg-white p-5 flex items-center justify-between sticker-interactive transition-transform duration-150">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.032em] text-black/70">
              Dominadas / Total
            </p>
            <p className="text-3xl font-bold text-black mt-1">
              {stats.masteredCards}{' '}
              <span className="text-base font-medium text-black/50">
                / {stats.totalCards}
              </span>
            </p>
          </div>
          <div className="w-12 h-12 rounded-[16px] border border-black bg-[#5c4ade] text-white flex items-center justify-center rotate-2 hover:rotate-0 transition-transform duration-200">
            <Layers className="w-5 h-5" />
          </div>
        </div>
      </section>

      {/* 7-Day Activity Bar Chart (Concrete Gray #cccccc band) */}
      <section className="rounded-[30px] border border-black bg-[#cccccc] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-full border border-black bg-[#ffd731] flex items-center justify-center">
              <TrendingUp className="w-4 h-4 text-black" />
            </span>
            <h2 className="text-base font-bold uppercase tracking-[0.032em] text-black">
              Actividad últimos 7 días
            </h2>
          </div>
          <span className="px-3 py-1 rounded-full border border-black bg-white text-xs font-bold uppercase tracking-[0.032em] text-black">
            Repasos por día
          </span>
        </div>

        <div className="rounded-[20px] border border-black bg-white p-4 grid grid-cols-7 gap-2 items-end h-36">
          {stats.weeklyActivity.map((day, idx) => {
            const heightPct =
              day.count === 0
                ? 8
                : Math.max(18, (day.count / maxDayCount) * 100);
            const barColors = [
              'bg-[#5c4ade]',
              'bg-[#55db9c]',
              'bg-[#ffd731]',
              'bg-[#e9ccff]',
              'bg-[#4da2ff]',
              'bg-[#fb4903]',
              'bg-black',
            ];
            return (
              <div
                key={day.date}
                className="flex flex-col items-center justify-end h-full gap-1.5"
              >
                <span className="text-xs font-bold text-black">
                  {day.count > 0 ? day.count : ''}
                </span>
                <div className="w-full max-w-[38px] flex-1 flex items-end">
                  <div
                    style={{ height: `${heightPct}%` }}
                    className={`w-full rounded-t-[10px] border border-black transition-all ${
                      day.count > 0
                        ? barColors[idx % barColors.length]
                        : 'bg-[#e9e9e9]'
                    }`}
                  />
                </div>
                <span className="text-xs font-bold text-black">{day.label}</span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Decks by Document */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <h2 className="text-base font-bold uppercase tracking-[0.032em] text-black">
            Mazos por apunte
          </h2>
        </div>

        {stats.decks.length === 0 ? (
          <div className="rounded-[20px] border border-black bg-white p-6 text-center text-sm font-medium text-black/70">
            Aún no tienes apuntes creados.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
            {stats.decks.map((deck, idx) => {
              const masteryPct =
                deck.totalCards > 0
                  ? Math.round((deck.masteredCards / deck.totalCards) * 100)
                  : 0;
              const surfaceColors = [
                'bg-white',
                'bg-[#e9ccff]',
                'bg-white',
                'bg-[#dceeff]',
              ];
              return (
                <div
                  key={deck.documentId}
                  className={`sticker-interactive rounded-[20px] border border-black p-5 flex flex-col gap-3 transition-transform duration-150 ${
                    surfaceColors[idx % surfaceColors.length]
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => onOpenDocument(deck.documentId)}
                      className="text-left min-h-[44px] flex-1"
                    >
                      <h3 className="text-lg font-bold text-black tracking-[-0.01em] line-clamp-1">
                        {deck.title}
                      </h3>
                      <p className="text-xs font-medium text-black/75 mt-0.5">
                        {deck.totalCards} tarjetas • {deck.masteredCards}{' '}
                        dominadas ({masteryPct}%)
                      </p>
                    </button>

                    <span
                      className={`px-3 py-1 rounded-full border border-black text-xs font-bold uppercase tracking-[0.032em] shrink-0 ${
                        deck.dueCards > 0
                          ? 'bg-[#ffd731] text-black'
                          : 'bg-[#e9e9e9] text-black'
                      }`}
                    >
                      {deck.dueCards} pendientes
                    </span>
                  </div>

                  {/* Mastery progress bar */}
                  <div className="w-full h-3 rounded-full border border-black bg-white overflow-hidden">
                    <div
                      style={{ width: `${masteryPct}%` }}
                      className="h-full bg-[#55db9c] border-r border-black transition-all"
                    />
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onOpenDocument(deck.documentId)}
                      className="min-h-[44px] flex-1 px-4 rounded-full border border-black bg-white text-xs font-bold tracking-[0.032em] uppercase text-black inline-flex items-center justify-center gap-1.5"
                    >
                      <BookOpen className="w-4 h-4" />
                      <span>Abrir</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onStartStudy(deck.documentId)}
                      disabled={deck.dueCards === 0}
                      className="min-h-[44px] flex-1 px-4 rounded-full border border-black bg-black text-white text-xs font-bold tracking-[0.032em] uppercase disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center justify-center gap-1.5"
                    >
                      <Play className="w-4 h-4" />
                      <span>Repasar</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
