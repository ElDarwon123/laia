'use client';

import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  FileText,
  FileUp,
  Layers,
  Loader2,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  applyCardBudget,
  type DirectionMode,
  type ParsedPdfDocument,
} from '@/lib/pdf-parser';
import type { BlockRecord, DocumentRecord } from '@/lib/types';

interface ImportModalProps {
  onClose: () => void;
  onImported: (result: {
    document: DocumentRecord;
    blocks: BlockRecord[];
  }) => void;
}

const SAMPLE_TEMPLATE = `TEMA 1 · LA PSICOLOGÍA

1.1. ¿Qué es la Psicología?
Definición: ciencia que estudia la conducta o comportamiento y los procesos mentales.
Objeto de estudio: lo que hacemos y los procesos internos que explican nuestras acciones.
Ejemplo: alguien escucha un grito, lo interpreta y actúa.

1.2. Escuelas históricas
Estructuralismo: Edward Titchener; estudia los elementos de la mente mediante introspección.
Funcionalismo: William James; estudia cómo funciona la mente y para qué sirve.
Conductismo: John B. Watson; se centra únicamente en la conducta observable.`;

export default function ImportModal({ onClose, onImported }: ImportModalProps) {
  const [sourceTab, setSourceTab] = useState<'pdf' | 'text'>('pdf');
  const [customTitle, setCustomTitle] = useState('');
  const [rawText, setRawText] = useState('');
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [preview, setPreview] = useState<ParsedPdfDocument | null>(null);
  const [directionMode, setDirectionMode] =
    useState<DirectionMode>('forward-only');
  const [deduplicate, setDeduplicate] = useState(true);
  const [maxCards, setMaxCards] = useState<number | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const budgeted = useMemo(() => {
    if (!preview) return null;
    return applyCardBudget(
      preview.blocks,
      directionMode,
      maxCards,
      deduplicate
    );
  }, [preview, directionMode, maxCards, deduplicate]);

  const handlePdfPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setLoadingPreview(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/import/preview', {
        method: 'POST',
        body: formData,
      });
      if (res.ok) {
        const data = (await res.json()) as ParsedPdfDocument;
        setPreview(data);
        setMaxCards(null);
      } else {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        setError(err.error ?? 'No se pudo leer el PDF');
      }
    } catch {
      setError('Error de conexión al analizar el PDF');
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleAnalyzeText = async () => {
    if (!rawText.trim()) {
      setError('Pega el texto con el formato para analizarlo.');
      return;
    }
    setLoadingPreview(true);
    setError(null);
    try {
      const res = await fetch('/api/import/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: customTitle.trim() || undefined,
          text: rawText,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as ParsedPdfDocument;
        setPreview(data);
        setMaxCards(null);
      } else {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        setError(err.error ?? 'No se pudo analizar el texto');
      }
    } catch {
      setError('Error de conexión al analizar el texto');
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleCommit = async () => {
    if (!preview || !budgeted || committing) return;
    setCommitting(true);
    setError(null);
    try {
      const res = await fetch('/api/import/commit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: preview.title,
          blocks: budgeted.blocks,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          document: DocumentRecord;
          blocks: BlockRecord[];
        };
        onImported(data);
      } else {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        setError(err.error ?? 'No se pudo guardar el apunte');
      }
    } catch {
      setError('Error al guardar el apunte importado');
    } finally {
      setCommitting(false);
    }
  };

  const sliderValue = budgeted
    ? maxCards ?? budgeted.maxPossibleCards
    : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center">
      <div className="fixed inset-0 bg-black/50" onClick={onClose} />

      <div className="animate-laia-pop relative z-10 w-full md:max-w-2xl max-h-[92dvh] flex flex-col bg-white border border-black rounded-t-[30px] md:rounded-[30px] overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-black bg-[#dceeff] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2">
            {preview && (
              <button
                type="button"
                onClick={() => {
                  setPreview(null);
                  setError(null);
                }}
                aria-label="Volver al origen"
                className="w-10 h-10 rounded-full border border-black bg-white text-black flex items-center justify-center"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <h2 className="text-base sm:text-lg font-bold uppercase tracking-[0.032em] text-black">
              {preview ? 'Ajustar tarjetas' : 'Importar apuntes'}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="w-11 h-11 rounded-full border border-black bg-white text-black flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {error && (
            <div className="px-4 py-3 rounded-[16px] border border-black bg-[#fb4903] text-white text-xs font-bold">
              {error}
            </div>
          )}

          {!preview ? (
            <>
              {/* Source Switcher */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSourceTab('pdf');
                    setError(null);
                  }}
                  className={`min-h-[44px] px-4 rounded-full border border-black text-xs font-bold uppercase tracking-[0.032em] inline-flex items-center justify-center gap-2 ${
                    sourceTab === 'pdf'
                      ? 'bg-[#ffd731] text-black'
                      : 'bg-white text-black'
                  }`}
                >
                  <FileUp className="w-4 h-4" />
                  <span>Subir PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSourceTab('text');
                    setError(null);
                  }}
                  className={`min-h-[44px] px-4 rounded-full border border-black text-xs font-bold uppercase tracking-[0.032em] inline-flex items-center justify-center gap-2 ${
                    sourceTab === 'text'
                      ? 'bg-[#e9ccff] text-black'
                      : 'bg-white text-black'
                  }`}
                >
                  <FileText className="w-4 h-4" />
                  <span>Pegar Texto</span>
                </button>
              </div>

              {sourceTab === 'pdf' ? (
                <div className="rounded-[20px] border border-black bg-[#dceeff] p-6 text-center space-y-4">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/pdf,.pdf"
                    onChange={(e) => void handlePdfPick(e)}
                    className="hidden"
                  />
                  <div className="w-14 h-14 mx-auto rounded-[16px] border border-black bg-[#ffd731] flex items-center justify-center">
                    <FileUp className="w-7 h-7 text-black" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-base font-bold text-black">
                      Selecciona tu PDF de apuntes
                    </p>
                    <p className="text-xs font-medium text-black/75 max-w-md mx-auto">
                      Calcularemos el estimado de tarjetas antes de guardar para
                      que puedas ajustar la cantidad exacta.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={loadingPreview}
                    className="min-h-[48px] px-6 rounded-full border border-black bg-black text-white text-xs font-bold uppercase tracking-[0.032em] inline-flex items-center gap-2 disabled:opacity-50"
                  >
                    {loadingPreview ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Analizando PDF...</span>
                      </>
                    ) : (
                      <span>Elegir archivo PDF</span>
                    )}
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="import-title"
                      className="block text-xs font-bold uppercase tracking-[0.032em] text-black"
                    >
                      Título (opcional)
                    </label>
                    <input
                      id="import-title"
                      type="text"
                      value={customTitle}
                      onChange={(e) => setCustomTitle(e.target.value)}
                      placeholder="Ej. TEMA 2 · MEMORIA Y APRENDIZAJE"
                      className="w-full min-h-[44px] px-4 rounded-[16px] border border-black bg-white text-base text-black placeholder:text-black/40 outline-none"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="import-raw-text"
                        className="block text-xs font-bold uppercase tracking-[0.032em] text-black"
                      >
                        Contenido con formato
                      </label>
                      <button
                        type="button"
                        onClick={() => setRawText(SAMPLE_TEMPLATE)}
                        className="px-3 py-1 rounded-full border border-black bg-[#55db9c] text-black text-[11px] font-bold uppercase tracking-[0.032em]"
                      >
                        Cargar plantilla
                      </button>
                    </div>
                    <textarea
                      id="import-raw-text"
                      rows={8}
                      value={rawText}
                      onChange={(e) => setRawText(e.target.value)}
                      placeholder={`1.1. Título de sección\nConcepto: definición clara aquí.\n• Otro término: explicación breve.\nEjemplo: caso práctico (no genera tarjeta).`}
                      className="w-full p-4 rounded-[20px] border border-black bg-white text-base text-black placeholder:text-black/40 outline-none resize-y"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleAnalyzeText()}
                    disabled={loadingPreview || !rawText.trim()}
                    className="w-full min-h-[48px] px-5 rounded-full border border-black bg-black text-white text-xs font-bold uppercase tracking-[0.032em] inline-flex items-center justify-center gap-2 disabled:opacity-40"
                  >
                    {loadingPreview ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Calculando tarjetas...</span>
                      </>
                    ) : (
                      <>
                        <SlidersHorizontal className="w-4 h-4" />
                        <span>Calcular estimado de tarjetas</span>
                      </>
                    )}
                  </button>
                </div>
              )}
            </>
          ) : (
            budgeted && (
              <div className="space-y-5">
                {/* Editable Title */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="preview-title"
                    className="block text-xs font-bold uppercase tracking-[0.032em] text-black"
                  >
                    Título del apunte
                  </label>
                  <input
                    id="preview-title"
                    type="text"
                    value={preview.title}
                    onChange={(e) =>
                      setPreview({ ...preview, title: e.target.value })
                    }
                    className="w-full min-h-[44px] px-4 rounded-[16px] border border-black bg-white text-base font-bold text-black outline-none"
                  />
                </div>

                {/* Live Estimator Summary Card */}
                <div className="rounded-[20px] border border-black bg-[#ffd731] p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-[0.032em] text-black/75">
                      Estimado a generar
                    </p>
                    <p className="text-3xl font-bold text-black">
                      {budgeted.estimatedCards} tarjetas
                    </p>
                    <p className="text-xs font-medium text-black/80">
                      De {preview.blocks.length} bloques detectados (máx.{' '}
                      {budgeted.maxPossibleCards} en este modo)
                      {budgeted.duplicatesRemoved > 0
                        ? ` · ${budgeted.duplicatesRemoved} repetida(s) filtrada(s)`
                        : ''}
                    </p>
                  </div>
                  <div className="w-12 h-12 rounded-[16px] border border-black bg-white flex items-center justify-center">
                    <Layers className="w-6 h-6 text-black" />
                  </div>
                </div>

                {/* Deduplication Toggle */}
                <div className="flex items-center justify-between gap-3 rounded-[16px] border border-black bg-white px-4 py-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-[0.032em] text-black">
                      Evitar tarjetas repetidas
                    </p>
                    <p className="text-xs font-medium text-black/70">
                      Filtra conceptos duplicados o repetidos en resúmenes finales.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setDeduplicate((v) => !v);
                      setMaxCards(null);
                    }}
                    className={`min-h-[40px] px-4 rounded-full border border-black text-xs font-bold uppercase tracking-[0.032em] shrink-0 ${
                      deduplicate
                        ? 'bg-[#55db9c] text-black'
                        : 'bg-[#e9e9e9] text-black'
                    }`}
                  >
                    {deduplicate ? 'Activado' : 'Desactivado'}
                  </button>
                </div>

                {/* Direction Mode Toggle */}
                <div className="space-y-2">
                  <p className="text-xs font-bold uppercase tracking-[0.032em] text-black">
                    Tipo de tarjetas
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setDirectionMode('forward-only');
                        setMaxCards(null);
                      }}
                      className={`min-h-[44px] px-4 rounded-full border border-black text-xs font-bold uppercase tracking-[0.032em] ${
                        directionMode === 'forward-only'
                          ? 'bg-[#5c4ade] text-white'
                          : 'bg-white text-black'
                      }`}
                    >
                      Solo directas (&gt;&gt;)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDirectionMode('mixed');
                        setMaxCards(null);
                      }}
                      className={`min-h-[44px] px-4 rounded-full border border-black text-xs font-bold uppercase tracking-[0.032em] ${
                        directionMode === 'mixed'
                          ? 'bg-[#5c4ade] text-white'
                          : 'bg-white text-black'
                      }`}
                    >
                      Mixto (:: y &gt;&gt;)
                    </button>
                  </div>
                </div>

                {/* Card Quantity Control */}
                <div className="rounded-[20px] border border-black bg-[#e9ccff] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="max-cards-input"
                      className="text-xs font-bold uppercase tracking-[0.032em] text-black"
                    >
                      Cantidad máxima de tarjetas
                    </label>
                    <input
                      id="max-cards-input"
                      type="number"
                      min={1}
                      max={Math.max(1, budgeted.maxPossibleCards)}
                      value={sliderValue}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        if (!Number.isNaN(val) && val > 0) {
                          setMaxCards(
                            Math.min(val, budgeted.maxPossibleCards)
                          );
                        }
                      }}
                      className="w-20 min-h-[40px] px-2.5 rounded-[12px] border border-black bg-white text-center text-base font-bold text-black outline-none"
                    />
                  </div>

                  <input
                    type="range"
                    min={1}
                    max={Math.max(1, budgeted.maxPossibleCards)}
                    value={sliderValue}
                    onChange={(e) => setMaxCards(Number(e.target.value))}
                    className="w-full accent-black cursor-pointer"
                  />

                  <div className="flex flex-wrap gap-1.5">
                    {[15, 25, 40, 60].map((preset) =>
                      preset < budgeted.maxPossibleCards ? (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setMaxCards(preset)}
                          className={`min-h-[36px] px-3 rounded-full border border-black text-xs font-bold ${
                            maxCards === preset
                              ? 'bg-black text-white'
                              : 'bg-white text-black'
                          }`}
                        >
                          {preset}
                        </button>
                      ) : null
                    )}
                    <button
                      type="button"
                      onClick={() => setMaxCards(null)}
                      className={`min-h-[36px] px-3 rounded-full border border-black text-xs font-bold ${
                        maxCards === null
                          ? 'bg-black text-white'
                          : 'bg-white text-black'
                      }`}
                    >
                      Todas ({budgeted.maxPossibleCards})
                    </button>
                  </div>

                  <p className="text-xs font-medium text-black/80">
                    Si reduces el límite, el texto sobrante se conserva íntegro
                    como apuntes normales sin generar tarjeta.
                  </p>
                </div>
              </div>
            )
          )}
        </div>

        {/* Footer Action */}
        {preview && budgeted && (
          <div className="px-5 py-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] border-t border-black bg-white flex gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[48px] px-5 rounded-full border border-black bg-white text-xs font-bold uppercase tracking-[0.032em] text-black"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => void handleCommit()}
              disabled={committing}
              className="min-h-[48px] flex-1 px-5 rounded-full border border-black bg-black text-white text-xs font-bold uppercase tracking-[0.032em] inline-flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {committing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Guardando...</span>
                </>
              ) : (
                <span>
                  Crear apunte ({budgeted.estimatedCards} tarjetas)
                </span>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
