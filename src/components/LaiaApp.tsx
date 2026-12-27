'use client';

import React, { useCallback, useRef, useState } from 'react';
import {
  BookOpen,
  FileUp,
  Layers,
  LayoutDashboard,
  Loader2,
  Menu,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import DashcardsView from './DashcardsView';
import OutlinerEditor from './OutlinerEditor';
import StudySession from './StudySession';
import type {
  BlockRecord,
  DashboardStats,
  DocumentRecord,
} from '@/lib/types';

type ActiveTab = 'notes' | 'dashcards' | 'study';

interface LaiaAppProps {
  initialDocuments: DocumentRecord[];
  initialActiveDocId: string | null;
  initialBlocks: BlockRecord[];
  initialStats: DashboardStats;
}

export default function LaiaApp({
  initialDocuments,
  initialActiveDocId,
  initialBlocks,
  initialStats,
}: LaiaAppProps) {
  const [documents, setDocuments] = useState<DocumentRecord[]>(initialDocuments);
  const [activeDocId, setActiveDocId] = useState<string | null>(
    initialActiveDocId
  );
  const [activeBlocks, setActiveBlocks] = useState<BlockRecord[]>(initialBlocks);
  const [stats, setStats] = useState<DashboardStats>(initialStats);
  const [tab, setTab] = useState<ActiveTab>('notes');
  const [studyDocId, setStudyDocId] = useState<string | undefined>(undefined);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [deleteCandidate, setDeleteCandidate] = useState<DocumentRecord | null>(
    null
  );
  const [creatingDoc, setCreatingDoc] = useState(false);
  const [importingPdf, setImportingPdf] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);

  const activeDoc = documents.find((d) => d.id === activeDocId) ?? null;

  const refreshStats = useCallback(async () => {
    const res = await fetch('/api/dashboard');
    if (res.ok) {
      const nextStats = (await res.json()) as DashboardStats;
      setStats(nextStats);
    }
  }, []);

  const refreshDocuments = useCallback(async () => {
    const res = await fetch('/api/documents');
    if (res.ok) {
      const data = (await res.json()) as { documents: DocumentRecord[] };
      setDocuments(data.documents);
    }
  }, []);

  const openDocument = useCallback(async (docId: string) => {
    setMobileDrawerOpen(false);
    const res = await fetch(`/api/documents/${docId}`);
    if (res.ok) {
      const data = (await res.json()) as {
        document: DocumentRecord;
        blocks: BlockRecord[];
      };
      setActiveDocId(data.document.id);
      setActiveBlocks(data.blocks);
      setTab('notes');
    }
  }, []);

  const createDocument = async () => {
    if (creatingDoc) return;
    setCreatingDoc(true);
    try {
      const res = await fetch('/api/documents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'Nuevo apunte' }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          document: DocumentRecord;
          blocks: BlockRecord[];
        };
        setDocuments((prev) => [data.document, ...prev]);
        setActiveDocId(data.document.id);
        setActiveBlocks(data.blocks);
        setTab('notes');
        setMobileDrawerOpen(false);
        void refreshStats();
      }
    } finally {
      setCreatingDoc(false);
    }
  };

  const handlePdfSelected = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || importingPdf) return;

    setImportingPdf(true);
    setImportError(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/import-pdf', {
        method: 'POST',
        body: formData,
      });
      if (res.ok) {
        const data = (await res.json()) as {
          document: DocumentRecord;
          blocks: BlockRecord[];
        };
        setDocuments((prev) => [data.document, ...prev]);
        setActiveDocId(data.document.id);
        setActiveBlocks(data.blocks);
        setTab('notes');
        setMobileDrawerOpen(false);
        void refreshStats();
      } else {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        setImportError(err.error ?? 'Error al importar el PDF');
      }
    } catch {
      setImportError('No se pudo conectar al importar el PDF');
    } finally {
      setImportingPdf(false);
    }
  };

  const confirmDeleteDocument = async () => {
    if (!deleteCandidate) return;
    const targetId = deleteCandidate.id;
    setDeleteCandidate(null);

    const res = await fetch(`/api/documents/${targetId}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      const remaining = documents.filter((d) => d.id !== targetId);
      setDocuments(remaining);
      if (activeDocId === targetId) {
        if (remaining[0]) {
          void openDocument(remaining[0].id);
        } else {
          setActiveDocId(null);
          setActiveBlocks([]);
        }
      }
      void refreshStats();
    }
  };

  const handleSavedMeta = useCallback(
    (meta: {
      documentId: string;
      title: string;
      cardCount: number;
      dueCount: number;
    }) => {
      setDocuments((prev) =>
        prev.map((d) =>
          d.id === meta.documentId
            ? {
                ...d,
                title: meta.title,
                cardCount: meta.cardCount,
                dueCount: meta.dueCount,
              }
            : d
        )
      );
      void refreshStats();
    },
    [refreshStats]
  );

  const startStudy = useCallback((docId?: string) => {
    setStudyDocId(docId);
    setTab('study');
    setMobileDrawerOpen(false);
  }, []);

  const SidebarContent = (
    <div className="flex flex-col h-full bg-[#ffffff] border-r border-black">
      {/* Brand Header */}
      <div className="px-4 py-4 border-b border-black flex items-center justify-between bg-[#dceeff]">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-full border border-black bg-[#ffffff] text-black flex items-center justify-center font-display text-lg leading-none">
            L
          </div>
          <span className="font-display text-xl tracking-tight text-black uppercase leading-none">
            LAIA
          </span>
        </div>

        <button
          type="button"
          onClick={() => setMobileDrawerOpen(false)}
          aria-label="Cerrar menú"
          className="md:hidden w-11 h-11 flex items-center justify-center rounded-full border border-black bg-white text-black"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Primary Pill Navigation */}
      <div className="p-3 space-y-2 border-b border-black bg-white">
        <button
          type="button"
          onClick={() => {
            setTab('dashcards');
            setMobileDrawerOpen(false);
          }}
          className={`w-full min-h-[44px] px-4 rounded-full border border-black text-xs font-bold tracking-[0.032em] uppercase flex items-center justify-between transition-colors ${
            tab === 'dashcards'
              ? 'bg-[#ffd731] text-black'
              : 'bg-white text-black hover:bg-[#e9e9e9]'
          }`}
        >
          <span className="inline-flex items-center gap-2">
            <LayoutDashboard className="w-4 h-4" />
            <span>Dashcards</span>
          </span>
          {stats.dueToday > 0 && (
            <span className="px-2 py-0.5 rounded-full border border-black bg-[#fb4903] text-white text-[11px] font-bold">
              {stats.dueToday}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => startStudy(undefined)}
          disabled={stats.dueToday === 0}
          className={`w-full min-h-[44px] px-4 rounded-full border border-black text-xs font-bold tracking-[0.032em] uppercase flex items-center justify-center gap-2 transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
            tab === 'study'
              ? 'bg-[#5c4ade] text-white'
              : 'bg-black text-white hover:bg-zinc-800'
          }`}
        >
          <Layers className="w-4 h-4" />
          <span>Estudiar todo</span>
        </button>
      </div>

      {/* Documents List */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2 bg-white">
        <div className="flex items-center justify-between gap-1.5 px-1">
          <span className="text-[12px] font-bold uppercase tracking-[0.032em] text-black">
            Apuntes
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => pdfInputRef.current?.click()}
              disabled={importingPdf}
              aria-label="Importar PDF"
              title="Importar PDF estructurado"
              className="min-h-[36px] px-2.5 rounded-full border border-black bg-[#ffd731] text-black text-xs font-bold tracking-[0.032em] uppercase inline-flex items-center gap-1 disabled:opacity-50"
            >
              {importingPdf ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FileUp className="w-3.5 h-3.5" />
              )}
              <span>PDF</span>
            </button>
            <button
              type="button"
              onClick={() => void createDocument()}
              disabled={creatingDoc}
              aria-label="Nuevo apunte"
              className="min-h-[36px] px-3 rounded-full border border-black bg-[#55db9c] text-black text-xs font-bold tracking-[0.032em] uppercase inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nuevo</span>
            </button>
          </div>
        </div>
        {importError && (
          <p className="px-2 py-1.5 rounded-[12px] border border-black bg-[#fb4903] text-white text-xs font-bold">
            {importError}
          </p>
        )}

        <div className="space-y-1.5 pt-1">
          {documents.map((doc) => {
            const isActive = tab === 'notes' && activeDocId === doc.id;
            return (
              <div
                key={doc.id}
                className={`group flex items-center gap-1 rounded-[16px] border border-black transition-colors ${
                  isActive ? 'bg-[#e9ccff]' : 'bg-white hover:bg-[#e9e9e9]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => void openDocument(doc.id)}
                  className="flex-1 min-w-0 min-h-[44px] px-3 py-2 text-left flex items-center justify-between gap-2"
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <BookOpen className="w-4 h-4 shrink-0 text-black" />
                    <span className="text-sm font-bold text-black truncate tracking-[-0.01em]">
                      {doc.title}
                    </span>
                  </span>
                  {(doc.cardCount ?? 0) > 0 && (
                    <span className="px-2 py-0.5 rounded-full border border-black bg-white text-black text-[11px] font-bold shrink-0">
                      {doc.cardCount}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setDeleteCandidate(doc)}
                  aria-label={`Eliminar ${doc.title}`}
                  className="w-10 h-10 flex items-center justify-center rounded-full text-black hover:bg-[#fb4903] hover:text-white md:opacity-0 md:group-hover:opacity-100 transition-opacity shrink-0 mr-1"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );

  return (
    <div className="h-[100dvh] flex flex-col bg-[#dceeff] overflow-hidden">
      <input
        ref={pdfInputRef}
        type="file"
        accept="application/pdf,.pdf"
        onChange={(e) => void handlePdfSelected(e)}
        className="hidden"
      />
      <div className="flex-1 flex flex-col md:flex-row min-h-0 overflow-hidden">
        {/* Desktop Sidebar */}
        <aside className="hidden md:flex md:w-72 md:shrink-0 flex-col">
          {SidebarContent}
        </aside>

        {/* Mobile Top Header */}
        <header className="md:hidden px-3 pt-[calc(0.5rem+env(safe-area-inset-top,0px))] pb-2 bg-[#dceeff] border-b border-black flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(true)}
            aria-label="Abrir apuntes y menú"
            className="w-11 h-11 flex items-center justify-center rounded-full border border-black bg-white text-black"
          >
            <Menu className="w-5 h-5" />
          </button>

          <span className="px-4 py-1.5 rounded-full border border-black bg-white text-xs font-bold tracking-[0.032em] uppercase text-black truncate">
            {tab === 'dashcards'
              ? 'Dashcards'
              : tab === 'study'
                ? 'Modo Estudio'
                : activeDoc?.title ?? 'Laia'}
          </span>

          <button
            type="button"
            onClick={() => void createDocument()}
            aria-label="Crear apunte"
            className="w-11 h-11 flex items-center justify-center rounded-full border border-black bg-[#ffd731] text-black"
          >
            <Plus className="w-5 h-5" />
          </button>
        </header>

        {/* Mobile Slide-over Drawer */}
        {mobileDrawerOpen && (
          <div className="md:hidden fixed inset-0 z-50 flex">
            <div
              className="fixed inset-0 bg-black/50"
              onClick={() => setMobileDrawerOpen(false)}
            />
            <div className="relative w-80 max-w-[85vw] h-full bg-white z-10 pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)]">
              {SidebarContent}
            </div>
          </div>
        )}

        {/* Main Content Area */}
        <main
          key={`${tab}-${activeDocId ?? 'none'}`}
          className="animate-laia-enter flex-1 flex flex-col min-w-0 min-h-0 md:p-5"
        >
          {tab === 'dashcards' ? (
            <DashcardsView
              stats={stats}
              onStartStudy={(docId) => startStudy(docId)}
              onOpenDocument={(docId) => void openDocument(docId)}
            />
          ) : tab === 'study' ? (
            <StudySession
              documentId={studyDocId}
              onExit={() => {
                setTab('dashcards');
                void refreshStats();
                void refreshDocuments();
              }}
              onCompletedReview={() => {
                void refreshStats();
                void refreshDocuments();
              }}
            />
          ) : activeDoc ? (
            <OutlinerEditor
              key={activeDoc.id}
              documentId={activeDoc.id}
              initialTitle={activeDoc.title}
              initialBlocks={activeBlocks}
              onSaved={handleSavedMeta}
              onStudyDocument={(docId) => startStudy(docId)}
            />
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-4">
              <div className="w-16 h-16 rounded-[20px] border border-black bg-[#e9ccff] flex items-center justify-center">
                <BookOpen className="w-8 h-8 text-black" />
              </div>
              <div className="space-y-1">
                <h2 className="text-xl font-bold text-black">
                  Sin apuntes seleccionados
                </h2>
                <p className="text-sm font-medium text-black/75">
                  Crea tu primer apunte para empezar a generar dashcards.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void createDocument()}
                className="min-h-[48px] px-6 rounded-full border border-black bg-black text-white text-sm font-bold tracking-[0.032em] uppercase inline-flex items-center gap-2"
              >
                <Plus className="w-4 h-4" />
                <span>Crear primer apunte</span>
              </button>
            </div>
          )}
        </main>

        {/* Mobile Bottom Navigation Bar (Thumb Zone) */}
        {tab !== 'study' && (
          <nav className="md:hidden bg-white border-t border-black px-3 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))] grid grid-cols-3 gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setTab('notes')}
              className={`min-h-[44px] rounded-full border border-black flex items-center justify-center gap-1.5 text-xs font-bold tracking-[0.032em] uppercase ${
                tab === 'notes' ? 'bg-[#e9ccff] text-black' : 'bg-white text-black'
              }`}
            >
              <BookOpen className="w-4 h-4" />
              <span>Apuntes</span>
            </button>

            <button
              type="button"
              onClick={() => setTab('dashcards')}
              className={`min-h-[44px] rounded-full border border-black flex items-center justify-center gap-1.5 text-xs font-bold tracking-[0.032em] uppercase relative ${
                tab === 'dashcards'
                  ? 'bg-[#ffd731] text-black'
                  : 'bg-white text-black'
              }`}
            >
              <LayoutDashboard className="w-4 h-4" />
              <span>Dash</span>
              {stats.dueToday > 0 && (
                <span className="px-1.5 py-0.2 rounded-full border border-black bg-[#fb4903] text-white text-[10px] font-bold">
                  {stats.dueToday}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => startStudy(undefined)}
              disabled={stats.dueToday === 0}
              className="min-h-[44px] rounded-full border border-black bg-black text-white flex items-center justify-center gap-1.5 text-xs font-bold tracking-[0.032em] uppercase disabled:opacity-40"
            >
              <Layers className="w-4 h-4" />
              <span>Estudiar</span>
            </button>
          </nav>
        )}
      </div>

      {/* Delete Confirmation Bottom Sheet (Mobile) / Modal (Desktop) */}
      {deleteCandidate && (
        <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setDeleteCandidate(null)}
          />
          <div className="relative z-10 w-full md:max-w-md bg-white border border-black rounded-t-[30px] md:rounded-[30px] p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))] space-y-4">
            <div className="space-y-1.5">
              <h3 className="text-xl font-bold text-black">Eliminar apunte</h3>
              <p className="text-sm font-medium text-black/80">
                ¿Seguro que deseas eliminar{' '}
                <span className="font-bold text-black">
                  {deleteCandidate.title}
                </span>
                ? Se perderán sus bloques y flashcards asociadas.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                onClick={() => setDeleteCandidate(null)}
                className="min-h-[48px] flex-1 px-4 rounded-full border border-black bg-white text-sm font-bold tracking-[0.032em] uppercase text-black"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void confirmDeleteDocument()}
                className="min-h-[48px] flex-1 px-4 rounded-full border border-black bg-[#fb4903] text-white text-sm font-bold tracking-[0.032em] uppercase"
              >
                Eliminar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
