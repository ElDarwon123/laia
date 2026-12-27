'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  IndentDecrease,
  IndentIncrease,
  Layers,
  Loader2,
  Play,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import { parseBlockFlashcards } from '@/lib/parser';
import type { BlockRecord } from '@/lib/types';

interface OutlinerEditorProps {
  documentId: string;
  initialTitle: string;
  initialBlocks: BlockRecord[];
  onSaved: (meta: {
    documentId: string;
    title: string;
    cardCount: number;
    dueCount: number;
  }) => void;
  onStudyDocument: (documentId: string) => void;
}

interface FlatBlock {
  block: BlockRecord;
  depth: number;
  hasChildren: boolean;
}

function buildFlatVisibleTree(blocks: BlockRecord[]): FlatBlock[] {
  const byParent = new Map<string | null, BlockRecord[]>();
  for (const blk of blocks) {
    const list = byParent.get(blk.parentId) ?? [];
    list.push(blk);
    byParent.set(blk.parentId, list);
  }
  for (const list of byParent.values()) {
    list.sort((a, b) => a.position - b.position);
  }

  const result: FlatBlock[] = [];
  const visited = new Set<string>();

  function walk(parentId: string | null, depth: number) {
    const children = byParent.get(parentId) ?? [];
    for (const child of children) {
      if (visited.has(child.id)) continue;
      visited.add(child.id);
      const grandChildren = byParent.get(child.id) ?? [];
      result.push({
        block: child,
        depth,
        hasChildren: grandChildren.length > 0,
      });
      if (!child.collapsed && grandChildren.length > 0) {
        walk(child.id, depth + 1);
      }
    }
  }

  walk(null, 0);
  return result;
}

function reindexSiblings(blocks: BlockRecord[]): BlockRecord[] {
  const byParent = new Map<string | null, BlockRecord[]>();
  for (const b of blocks) {
    const list = byParent.get(b.parentId) ?? [];
    list.push(b);
    byParent.set(b.parentId, list);
  }
  const updated = new Map<string, number>();
  for (const list of byParent.values()) {
    list.sort((a, b) => a.position - b.position);
    list.forEach((b, idx) => updated.set(b.id, idx));
  }
  return blocks.map((b) => ({
    ...b,
    position: updated.get(b.id) ?? b.position,
  }));
}

export default function OutlinerEditor({
  documentId,
  initialTitle,
  initialBlocks,
  onSaved,
  onStudyDocument,
}: OutlinerEditorProps) {
  const [title, setTitle] = useState(initialTitle);
  const [blocks, setBlocks] = useState<BlockRecord[]>(initialBlocks);
  const [focusedId, setFocusedId] = useState<string | null>(
    initialBlocks[0]?.id ?? null
  );
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('saved');
  const [liveCounts, setLiveCounts] = useState<{
    cardCount: number;
    dueCount: number;
  } | null>(null);
  const [previewBlockId, setPreviewBlockId] = useState<string | null>(null);

  const inputRefs = useRef<Map<string, HTMLTextAreaElement>>(new Map());
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const titleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingBlocksRef = useRef<BlockRecord[] | null>(null);

  const flatList = useMemo(() => buildFlatVisibleTree(blocks), [blocks]);

  const totalParsedCards = useMemo(() => {
    return blocks.reduce(
      (sum, b) => sum + parseBlockFlashcards(b.content).length,
      0
    );
  }, [blocks]);

  const persistBlocks = useCallback(
    async (
      nextBlocks: BlockRecord[],
      currentTitle: string,
      keepalive = false
    ) => {
      if (!keepalive) setSaveState('saving');
      pendingBlocksRef.current = null;
      try {
        const res = await fetch(`/api/documents/${documentId}/blocks`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          keepalive,
          body: JSON.stringify({
            blocks: nextBlocks.map((b) => ({
              id: b.id,
              parentId: b.parentId,
              position: b.position,
              content: b.content,
              collapsed: b.collapsed,
            })),
          }),
        });
        if (res.ok && !keepalive) {
          const data = (await res.json()) as {
            cardCount: number;
            dueCount: number;
          };
          setLiveCounts(data);
          setSaveState('saved');
          try {
            localStorage.removeItem(`laia-draft-${documentId}`);
          } catch {
            // ignore storage errors
          }
          onSaved({
            documentId,
            title: currentTitle,
            cardCount: data.cardCount,
            dueCount: data.dueCount,
          });
        }
      } catch {
        if (!keepalive) setSaveState('idle');
      }
    },
    [documentId, onSaved]
  );

  const scheduleSave = useCallback(
    (nextBlocks: BlockRecord[], immediate = false) => {
      pendingBlocksRef.current = nextBlocks;
      try {
        localStorage.setItem(
          `laia-draft-${documentId}`,
          JSON.stringify(nextBlocks)
        );
      } catch {
        // ignore storage errors
      }
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      if (immediate) {
        void persistBlocks(nextBlocks, title);
      } else {
        setSaveState('saving');
        saveTimerRef.current = setTimeout(() => {
          void persistBlocks(nextBlocks, title);
        }, 450);
      }
    },
    [documentId, persistBlocks, title]
  );

  // Flush unsaved edits if user closes tab or switches apps
  useEffect(() => {
    const flush = () => {
      if (pendingBlocksRef.current) {
        void persistBlocks(pendingBlocksRef.current, title, true);
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [persistBlocks, title]);

  const handleTitleChange = (newTitle: string) => {
    setTitle(newTitle);
    setSaveState('saving');
    if (titleTimerRef.current) clearTimeout(titleTimerRef.current);
    titleTimerRef.current = setTimeout(async () => {
      const trimmed = newTitle.trim();
      if (!trimmed) return;
      const res = await fetch(`/api/documents/${documentId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: trimmed }),
      });
      if (res.ok) {
        setSaveState('saved');
        onSaved({
          documentId,
          title: trimmed,
          cardCount: liveCounts?.cardCount ?? totalParsedCards,
          dueCount: liveCounts?.dueCount ?? totalParsedCards,
        });
      }
    }, 500);
  };

  const focusBlock = (id: string, cursorAtEnd = true) => {
    requestAnimationFrame(() => {
      const el = inputRefs.current.get(id);
      if (el) {
        el.focus();
        if (cursorAtEnd) {
          const len = el.value.length;
          el.setSelectionRange(len, len);
        }
      }
    });
  };

  const autoResize = (el: HTMLTextAreaElement | null) => {
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  };

  useEffect(() => {
    for (const el of inputRefs.current.values()) {
      autoResize(el);
    }
  }, [flatList]);

  const updateContent = (id: string, content: string) => {
    const next = blocks.map((b) => (b.id === id ? { ...b, content } : b));
    setBlocks(next);
    scheduleSave(next);
  };

  const toggleCollapse = (id: string) => {
    const next = blocks.map((b) =>
      b.id === id ? { ...b, collapsed: !b.collapsed } : b
    );
    setBlocks(next);
    scheduleSave(next, true);
  };

  const addSiblingBelow = (afterId: string) => {
    const target = blocks.find((b) => b.id === afterId);
    if (!target) return;
    const now = new Date().toISOString();
    const newId = crypto.randomUUID();
    const siblings = blocks
      .filter((b) => b.parentId === target.parentId)
      .sort((a, b) => a.position - b.position);
    const targetIdx = siblings.findIndex((b) => b.id === afterId);

    const newBlock: BlockRecord = {
      id: newId,
      documentId,
      parentId: target.parentId,
      position: target.position + 0.5,
      content: '',
      collapsed: false,
      createdAt: now,
      updatedAt: now,
    };

    const hasChildren = blocks.some((b) => b.parentId === target.id);
    if (hasChildren && !target.collapsed) {
      newBlock.parentId = target.id;
      newBlock.position = -1;
    } else if (targetIdx !== -1) {
      newBlock.position = target.position + 0.5;
    }

    const next = reindexSiblings([...blocks, newBlock]);
    setBlocks(next);
    setFocusedId(newId);
    scheduleSave(next, true);
    focusBlock(newId);
  };

  const indentBlock = (id: string) => {
    const target = blocks.find((b) => b.id === id);
    if (!target) return;
    const siblings = blocks
      .filter((b) => b.parentId === target.parentId)
      .sort((a, b) => a.position - b.position);
    const idx = siblings.findIndex((b) => b.id === id);
    if (idx <= 0) return;

    const prevSibling = siblings[idx - 1];
    const prevChildren = blocks.filter((b) => b.parentId === prevSibling.id);
    const next = reindexSiblings(
      blocks.map((b) => {
        if (b.id === id) {
          return {
            ...b,
            parentId: prevSibling.id,
            position: prevChildren.length,
          };
        }
        if (b.id === prevSibling.id && b.collapsed) {
          return { ...b, collapsed: false };
        }
        return b;
      })
    );
    setBlocks(next);
    scheduleSave(next, true);
    focusBlock(id);
  };

  const outdentBlock = (id: string) => {
    const target = blocks.find((b) => b.id === id);
    if (!target || !target.parentId) return;
    const parent = blocks.find((b) => b.id === target.parentId);
    if (!parent) return;

    const next = reindexSiblings(
      blocks.map((b) =>
        b.id === id
          ? {
              ...b,
              parentId: parent.parentId,
              position: parent.position + 0.5,
            }
          : b
      )
    );
    setBlocks(next);
    scheduleSave(next, true);
    focusBlock(id);
  };

  const deleteBlock = (id: string) => {
    if (blocks.length <= 1) {
      updateContent(id, '');
      return;
    }
    const flatIdx = flatList.findIndex((f) => f.block.id === id);
    const prevFlat = flatIdx > 0 ? flatList[flatIdx - 1] : null;

    const toRemove = new Set<string>([id]);
    let added = true;
    while (added) {
      added = false;
      for (const b of blocks) {
        if (b.parentId && toRemove.has(b.parentId) && !toRemove.has(b.id)) {
          toRemove.add(b.id);
          added = true;
        }
      }
    }

    const next = reindexSiblings(blocks.filter((b) => !toRemove.has(b.id)));
    setBlocks(next);
    scheduleSave(next, true);
    if (prevFlat) {
      setFocusedId(prevFlat.block.id);
      focusBlock(prevFlat.block.id);
    }
  };

  const insertTokenAtFocused = (token: string, wrapSelection = false) => {
    const id = focusedId ?? flatList[0]?.block.id;
    if (!id) return;
    const el = inputRefs.current.get(id);
    const blk = blocks.find((b) => b.id === id);
    if (!blk) return;

    if (!el) {
      updateContent(id, `${blk.content}${token}`);
      focusBlock(id);
      return;
    }

    const start = el.selectionStart ?? blk.content.length;
    const end = el.selectionEnd ?? blk.content.length;
    const selected = blk.content.slice(start, end);

    let nextValue: string;
    let nextCursor: number;

    if (wrapSelection) {
      const inner = selected || 'respuesta';
      nextValue = `${blk.content.slice(0, start)}{{${inner}}}${blk.content.slice(end)}`;
      nextCursor = start + 2 + inner.length;
    } else {
      const needsLeadingSpace =
        start > 0 && blk.content[start - 1] !== ' ' ? ' ' : '';
      const insertText = `${needsLeadingSpace}${token} `;
      nextValue = `${blk.content.slice(0, start)}${insertText}${blk.content.slice(end)}`;
      nextCursor = start + insertText.length;
    }

    updateContent(id, nextValue);
    requestAnimationFrame(() => {
      const targetEl = inputRefs.current.get(id);
      if (targetEl) {
        targetEl.focus();
        if (wrapSelection && !selected) {
          targetEl.setSelectionRange(start + 2, nextCursor);
        } else {
          targetEl.setSelectionRange(nextCursor, nextCursor);
        }
      }
    });
  };

  const handleKeyDown = (
    e: React.KeyboardEvent<HTMLTextAreaElement>,
    block: BlockRecord,
    flatIdx: number
  ) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      addSiblingBelow(block.id);
    } else if (e.key === 'Tab') {
      e.preventDefault();
      if (e.shiftKey) {
        outdentBlock(block.id);
      } else {
        indentBlock(block.id);
      }
    } else if (e.key === 'Backspace' && block.content === '') {
      const hasChildren = blocks.some((b) => b.parentId === block.id);
      if (!hasChildren && blocks.length > 1) {
        e.preventDefault();
        deleteBlock(block.id);
      }
    } else if (e.key === 'ArrowUp' && flatIdx > 0) {
      const el = e.currentTarget;
      if (el.selectionStart === 0 && el.selectionEnd === 0) {
        e.preventDefault();
        const prevId = flatList[flatIdx - 1].block.id;
        setFocusedId(prevId);
        focusBlock(prevId);
      }
    } else if (e.key === 'ArrowDown' && flatIdx < flatList.length - 1) {
      const el = e.currentTarget;
      if (el.selectionStart === el.value.length) {
        e.preventDefault();
        const nextId = flatList[flatIdx + 1].block.id;
        setFocusedId(nextId);
        focusBlock(nextId);
      }
    }
  };

  return (
    <div className="flex flex-col flex-1 min-h-0 bg-white md:rounded-[30px] md:border md:border-black overflow-hidden">
      {/* Document Header */}
      <div className="px-4 sm:px-8 pt-4 pb-3 border-b border-black bg-[#ffffff] flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold tracking-[0.032em] uppercase">
            <button
              type="button"
              onClick={() => void persistBlocks(blocks, title)}
              className="min-h-[36px] px-3 rounded-full border border-black bg-[#e9e9e9] text-black inline-flex items-center gap-1.5"
              title="Guardar cambios ahora"
            >
              {saveState === 'saving' ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Guardando...</span>
                </>
              ) : saveState === 'saved' ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Guardado</span>
                </>
              ) : (
                <>
                  <Save className="w-3.5 h-3.5" />
                  <span>Guardar</span>
                </>
              )}
            </button>

            <span className="min-h-[36px] px-3 rounded-full border border-black bg-[#ffd731] text-black inline-flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5" />
              <span>{liveCounts?.cardCount ?? totalParsedCards} tarjetas</span>
            </span>
          </div>

          <button
            type="button"
            onClick={() => onStudyDocument(documentId)}
            disabled={(liveCounts?.cardCount ?? totalParsedCards) === 0}
            className="min-h-[44px] px-5 rounded-full border border-black bg-black text-white text-xs font-bold tracking-[0.032em] uppercase inline-flex items-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Estudiar</span>
          </button>
        </div>

        <input
          type="text"
          value={title}
          onChange={(e) => handleTitleChange(e.target.value)}
          placeholder="Título del apunte..."
          aria-label="Título del apunte"
          className="w-full text-2xl sm:text-3xl font-bold tracking-[-0.01em] text-black bg-transparent border-none outline-none placeholder:text-black/40"
        />

        {/* Quick syntax legend */}
        <p className="text-xs font-medium text-black/80 leading-relaxed">
          Sintaxis:{' '}
          <code className="px-2 py-0.5 rounded-full border border-black bg-[#e9ccff] text-black font-mono font-bold">
            ::
          </code>{' '}
          bidireccional{' '}
          <code className="px-2 py-0.5 rounded-full border border-black bg-[#55db9c] text-black font-mono font-bold">
            &gt;&gt;
          </code>{' '}
          directa{' '}
          <code className="px-2 py-0.5 rounded-full border border-black bg-[#ffd731] text-black font-mono font-bold">
            {'{{texto}}'}
          </code>{' '}
          cloze. Usa{' '}
          <kbd className="px-2 py-0.5 rounded-full border border-black bg-white text-black font-mono font-bold">
            Tab
          </kbd>{' '}
          para anidar.
        </p>
      </div>

      {/* Outliner Blocks Canvas */}
      <div className="flex-1 overflow-y-auto px-3 sm:px-8 py-4 space-y-1.5 bg-white">
        {flatList.map(({ block, depth, hasChildren }, flatIdx) => {
          const cards = parseBlockFlashcards(block.content);
          const isFocused = focusedId === block.id;

          return (
            <div key={block.id} className="space-y-1">
              <div
                style={{ paddingLeft: `${Math.min(depth, 6) * 20}px` }}
                className={`group flex items-start gap-1.5 py-1 pr-1.5 rounded-[16px] border transition-all duration-150 ${
                  isFocused
                    ? 'bg-[#dceeff] border-black'
                    : 'border-transparent hover:bg-[#e9e9e9]/60'
                }`}
              >
                {/* Collapse / Bullet control (44px touch target) */}
                <div className="flex items-center shrink-0">
                  {hasChildren ? (
                    <button
                      type="button"
                      onClick={() => toggleCollapse(block.id)}
                      aria-label={block.collapsed ? 'Expandir bloque' : 'Colapsar bloque'}
                      className="w-9 h-11 flex items-center justify-center rounded-full text-black hover:bg-white border border-transparent hover:border-black"
                    >
                      {block.collapsed ? (
                        <ChevronRight className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </button>
                  ) : (
                    <div className="w-9 h-11 flex items-center justify-center">
                      <span
                        className={`w-2.5 h-2.5 rounded-full border border-black transition-colors duration-150 ${
                          cards.length > 0 ? 'bg-[#ffd731] scale-110' : 'bg-white'
                        }`}
                      />
                    </div>
                  )}
                </div>

                {/* Block Textarea */}
                <div className="flex-1 min-w-0 py-2">
                  <textarea
                    ref={(el) => {
                      if (el) {
                        inputRefs.current.set(block.id, el);
                        autoResize(el);
                      } else {
                        inputRefs.current.delete(block.id);
                      }
                    }}
                    rows={1}
                    value={block.content}
                    onFocus={() => setFocusedId(block.id)}
                    onChange={(e) => {
                      updateContent(block.id, e.target.value);
                      autoResize(e.target);
                    }}
                    onKeyDown={(e) => handleKeyDown(e, block, flatIdx)}
                    placeholder="Escribe un concepto o usa ::, >>, {{cloze}}..."
                    className="w-full resize-none bg-transparent text-[15px] font-medium leading-[1.45] tracking-[-0.01em] text-black placeholder:text-black/40 outline-none overflow-hidden"
                  />
                </div>

                {/* Interactive Card Preview Toggle & Delete Button */}
                <div className="flex items-center gap-1 shrink-0 pt-1">
                  {cards.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewBlockId((prev) =>
                          prev === block.id ? null : block.id
                        )
                      }
                      title="Ver vista previa de tarjetas"
                      className={`sticker-interactive inline-flex items-center gap-1 px-2.5 h-8 rounded-full border border-black text-xs font-bold ${
                        previewBlockId === block.id
                          ? 'bg-[#ffd731] text-black'
                          : 'bg-[#5c4ade] text-white'
                      }`}
                    >
                      <Layers className="w-3.5 h-3.5" />
                      <span>{cards.length}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => deleteBlock(block.id)}
                    aria-label="Eliminar bloque"
                    className={`w-10 h-10 flex items-center justify-center rounded-full text-black hover:bg-[#fb4903] hover:text-white border border-transparent hover:border-black transition-opacity ${
                      isFocused
                        ? 'opacity-100'
                        : 'opacity-50 md:opacity-0 md:group-hover:opacity-100'
                    }`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Inline Live Flashcard Preview Drawer */}
              {previewBlockId === block.id && cards.length > 0 && (
                <div
                  style={{ marginLeft: `${Math.min(depth, 6) * 20 + 36}px` }}
                  className="animate-laia-pop rounded-[16px] border border-black bg-[#e9ccff] p-3 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-[0.032em] text-black">
                      Vista previa ({cards.length} tarjeta{cards.length === 1 ? '' : 's'})
                    </span>
                    <button
                      type="button"
                      onClick={() => setPreviewBlockId(null)}
                      className="text-[11px] font-bold uppercase tracking-[0.032em] px-2 py-0.5 rounded-full border border-black bg-white text-black"
                    >
                      Cerrar
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {cards.map((c) => (
                      <div
                        key={c.cardKey}
                        className="rounded-[12px] border border-black bg-white p-2.5 text-xs space-y-1"
                      >
                        <p className="font-bold text-black">{c.front}</p>
                        <p className="text-black/75 border-t border-black/20 pt-1">
                          {c.back}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })}

        <button
          type="button"
          onClick={() => {
            const last = flatList[flatList.length - 1];
            if (last) addSiblingBelow(last.block.id);
          }}
          className="mt-3 min-h-[44px] px-4 rounded-full border border-black bg-white hover:bg-[#e9e9e9] text-xs font-bold tracking-[0.032em] uppercase text-black inline-flex items-center gap-2"
        >
          <Plus className="w-4 h-4" />
          <span>Añadir bloque</span>
        </button>
      </div>

      {/* Mobile & Touch Quick-Action Toolbar */}
      <div className="border-t border-black bg-[#e9ccff] px-3 py-2 flex items-center gap-2 overflow-x-auto">
        <button
          type="button"
          onClick={() => insertTokenAtFocused('::')}
          className="min-h-[44px] px-4 rounded-full border border-black bg-white text-sm font-mono font-bold text-black shrink-0"
          title="Insertar tarjeta bidireccional"
        >
          ::
        </button>
        <button
          type="button"
          onClick={() => insertTokenAtFocused('>>')}
          className="min-h-[44px] px-4 rounded-full border border-black bg-white text-sm font-mono font-bold text-black shrink-0"
          title="Insertar tarjeta directa"
        >
          &gt;&gt;
        </button>
        <button
          type="button"
          onClick={() => insertTokenAtFocused('{{}}', true)}
          className="min-h-[44px] px-4 rounded-full border border-black bg-[#ffd731] text-sm font-mono font-bold text-black shrink-0"
          title="Crear cloze"
        >
          {'{{ }}'}
        </button>
        <button
          type="button"
          onClick={() => focusedId && outdentBlock(focusedId)}
          disabled={!focusedId}
          aria-label="Desanidar bloque"
          className="min-h-[44px] px-4 rounded-full border border-black bg-white text-black disabled:opacity-40 inline-flex items-center gap-1.5 text-xs font-bold tracking-[0.032em] uppercase shrink-0"
        >
          <IndentDecrease className="w-4 h-4" />
          <span className="hidden sm:inline">Desanidar</span>
        </button>
        <button
          type="button"
          onClick={() => focusedId && indentBlock(focusedId)}
          disabled={!focusedId}
          aria-label="Anidar bloque"
          className="min-h-[44px] px-4 rounded-full border border-black bg-white text-black disabled:opacity-40 inline-flex items-center gap-1.5 text-xs font-bold tracking-[0.032em] uppercase shrink-0"
        >
          <IndentIncrease className="w-4 h-4" />
          <span className="hidden sm:inline">Anidar</span>
        </button>
      </div>
    </div>
  );
}
