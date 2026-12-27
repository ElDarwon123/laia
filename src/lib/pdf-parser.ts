import crypto from 'node:crypto';
import { parseBlockFlashcards } from './parser';
import type { BlockRecord } from './types';

export interface ParsedPdfDocument {
  title: string;
  blocks: Omit<BlockRecord, 'documentId' | 'createdAt' | 'updatedAt'>[];
}

export type DirectionMode = 'mixed' | 'forward-only';

function normalizeWords(text: string): Set<string> {
  const stopWords = new Set([
    'el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas', 'de', 'del',
    'en', 'y', 'o', 'a', 'que', 'es', 'son', 'se', 'por', 'para', 'con',
    'como', 'su', 'sus', 'al', 'lo', 'le', 'les', 'si', 'no', 'más',
  ]);
  const clean = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ');
  const words = clean
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !stopWords.has(w));
  return new Set(words);
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const w of a) {
    if (b.has(w)) intersection++;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

function downgradeToPlainNote(content: string): string {
  return content
    .replace(' :: ', ': ')
    .replace(' >> ', ': ')
    .replace(' << ', ': ');
}

/**
 * Adjusts generated blocks to respect direction mode, deduplication, and an optional maxCards cap.
 * Excess or duplicate flashcard blocks are downgraded to plain note blocks (Term: explanation)
 * so no study content is ever lost.
 */
export function applyCardBudget(
  rawBlocks: Omit<BlockRecord, 'documentId' | 'createdAt' | 'updatedAt'>[],
  directionMode: DirectionMode,
  maxCards: number | null,
  deduplicate = true
): {
  blocks: Omit<BlockRecord, 'documentId' | 'createdAt' | 'updatedAt'>[];
  estimatedCards: number;
  maxPossibleCards: number;
  duplicatesRemoved: number;
} {
  // 1. Apply directionMode first
  let modeBlocks = rawBlocks.map((b) => {
    if (directionMode === 'forward-only' && b.content.includes(' :: ')) {
      return { ...b, content: b.content.replace(' :: ', ' >> ') };
    }
    return b;
  });

  // 2. Deduplicate identical or near-duplicate cards (e.g., repeated concepts in final summary)
  let duplicatesRemoved = 0;
  if (deduplicate) {
    const seenPairs: Array<{ frontNorm: string; words: Set<string> }> = [];
    modeBlocks = modeBlocks.map((b) => {
      const specs = parseBlockFlashcards(b.content);
      if (specs.length === 0) return b;

      const primary = specs[0];
      const frontNorm = primary.front
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9\s]/g, ' ')
        .trim();
      const combinedWords = normalizeWords(`${primary.front} ${primary.back}`);

      const isDuplicate = seenPairs.some((prev) => {
        if (prev.frontNorm === frontNorm && jaccardSimilarity(prev.words, combinedWords) >= 0.45) {
          return true;
        }
        return jaccardSimilarity(prev.words, combinedWords) >= 0.62;
      });

      if (isDuplicate) {
        duplicatesRemoved += specs.length;
        return { ...b, content: downgradeToPlainNote(b.content) };
      }

      seenPairs.push({ frontNorm, words: combinedWords });
      return b;
    });
  }

  const maxPossibleCards = modeBlocks.reduce(
    (sum, b) => sum + parseBlockFlashcards(b.content).length,
    0
  );

  if (!maxCards || maxCards >= maxPossibleCards) {
    return {
      blocks: modeBlocks,
      estimatedCards: maxPossibleCards,
      maxPossibleCards,
      duplicatesRemoved,
    };
  }

  // 3. Keep up to maxCards, downgrading excess cards to plain note blocks
  let remaining = Math.max(0, maxCards);
  const budgeted = modeBlocks.map((b) => {
    const count = parseBlockFlashcards(b.content).length;
    if (count === 0) return b;

    if (remaining >= count) {
      remaining -= count;
      return b;
    }

    // If only 1 card slot remains and this is a bidirectional (2-card) block, downgrade to >>
    if (remaining === 1 && count === 2 && b.content.includes(' :: ')) {
      remaining = 0;
      return { ...b, content: b.content.replace(' :: ', ' >> ') };
    }

    return { ...b, content: downgradeToPlainNote(b.content) };
  });

  const estimatedCards = budgeted.reduce(
    (sum, b) => sum + parseBlockFlashcards(b.content).length,
    0
  );

  return {
    blocks: budgeted,
    estimatedCards,
    maxPossibleCards,
    duplicatesRemoved,
  };
}

const NON_CARD_LABELS = new Set([
  'ejemplo',
  'ejemplos',
  'nota',
  'consejo de estudio',
  'comparación rápida',
  'índice',
  'material de estudio',
]);

function isLikelyHeading(line: string): boolean {
  if (line.length < 4 || line.length > 72) return false;
  if (/[.:;!?]$/.test(line) && !/^\d+\.\d+/.test(line) && !/\?$/.test(line)) {
    return false;
  }
  if (/^[•\-–]/.test(line)) return false;
  if (/^[A-ZÁÉÍÓÚÑ0-9]/.test(line)) {
    // Avoid treating short table fragments or single words as headings unless numbered
    if (/^\d+\.\d+/.test(line) || /^[A-Z]\)\s+/.test(line)) return true;
    // Title-case or multi-word phrase without colon
    if (!line.includes(':') && line.split(/\s+/).length >= 2) return true;
  }
  return false;
}

function isNewLogicalStart(line: string): boolean {
  if (/^\d+\.\d+\.?\s+/.test(line)) return true;
  if (/^[A-Z]\)\s+/.test(line)) return true;
  if (/^[•\-–]\s+/.test(line)) return true;
  if (/^\d+\.\s+/.test(line)) return true;
  if (/^[A-ZÁÉÍÓÚÑ][^:]{1,65}:\s+/.test(line)) return true;
  if (isLikelyHeading(line)) return true;
  return false;
}

function formatAsFlashcardIfApplicable(rawLine: string): string {
  const cleaned = rawLine
    .replace(/^[•\-–]\s+/, '')
    .replace(/^\d+\.\s+/, '')
    .trim();

  // Match "Term: explanation"
  const colonMatch = cleaned.match(/^([^:]{2,75}):\s+(.+)$/);
  if (!colonMatch) return cleaned;

  const term = colonMatch[1].trim();
  const explanation = colonMatch[2].trim();
  if (!term || !explanation) return cleaned;

  const lowerTerm = term.toLowerCase();
  if (NON_CARD_LABELS.has(lowerTerm)) {
    return `${term}: ${explanation}`;
  }

  // Short concise definitions work well bidirectionally (::); longer ones work best forward (>>)
  const separator = explanation.length <= 75 ? '::' : '>>';
  return `${term} ${separator} ${explanation}`;
}

/**
 * Parses extracted PDF pages (matching structured study notes like Tema_1_Psicologia)
 * into a hierarchical list of Laia blocks with automatic >> / :: flashcard syntax.
 */
export function parseStructuredPdfText(
  pages: string[],
  fallbackTitle = 'Apunte importado'
): ParsedPdfDocument {
  // 1. Extract title from page 1
  const page1Lines = (pages[0] ?? '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  let title = fallbackTitle;
  const temaIdx = page1Lines.findIndex((l) => /^TEMA\s+\d+/i.test(l));
  if (temaIdx !== -1) {
    const temaLine = page1Lines[temaIdx];
    if (temaLine.includes('·')) {
      title = temaLine.replace(/\s+\d+$/, '').trim();
    } else if (page1Lines[temaIdx + 1]) {
      title = `${temaLine} · ${page1Lines[temaIdx + 1]}`;
    } else {
      title = temaLine;
    }
  } else if (page1Lines[0]) {
    title = page1Lines[0].slice(0, 80);
  }

  // 2. Collect content lines from page 2+ (or page 1 if single-page PDF)
  const startPage = pages.length > 1 ? 1 : 0;
  const rawLines: string[] = [];

  for (let p = startPage; p < pages.length; p++) {
    const lines = pages[p].split(/\r?\n/);
    for (const raw of lines) {
      const line = raw.trim();
      if (!line) continue;
      // Skip repeated page headers/footers like "TEMA 1 · LA PSICOLOGÍA 2" or standalone page numbers
      if (/^TEMA\s+\d+\s*·.*\d+$/i.test(line)) continue;
      if (/^\d{1,3}$/.test(line)) continue;
      rawLines.push(line);
    }
  }

  // 3. Skip Índice section if present
  const filteredLines: string[] = [];
  let skippingIndex = false;
  for (const line of rawLines) {
    if (/^Índice$/i.test(line)) {
      skippingIndex = true;
      continue;
    }
    if (skippingIndex) {
      if (/^\d+\.\d+\.?\s+/.test(line) || (!/^[•\-–]/.test(line) && isLikelyHeading(line))) {
        skippingIndex = false;
      } else {
        continue;
      }
    }
    filteredLines.push(line);
  }

  // 4. Rejoin wrapped lines into logical blocks
  const logicalLines: string[] = [];
  for (const line of filteredLines) {
    if (logicalLines.length === 0 || isNewLogicalStart(line)) {
      logicalLines.push(line);
    } else {
      logicalLines[logicalLines.length - 1] = `${logicalLines[logicalLines.length - 1]} ${line}`;
    }
  }

  // 5. Build hierarchical block tree
  const blocks: Omit<BlockRecord, 'documentId' | 'createdAt' | 'updatedAt'>[] = [];
  let rootPosition = 0;
  let currentSectionId: string | null = null;
  let sectionChildPos = 0;
  let currentSubId: string | null = null;
  let subChildPos = 0;

  for (const line of logicalLines) {
    const isMajorSection =
      /^\d+\.\d+\.?\s+/.test(line) ||
      /^Métodos de investigación/i.test(line) ||
      /^Conceptos importantes/i.test(line) ||
      /^Esquema final/i.test(line);

    if (isMajorSection) {
      const id = crypto.randomUUID();
      blocks.push({
        id,
        parentId: null,
        position: rootPosition++,
        content: line,
        collapsed: false,
      });
      currentSectionId = id;
      sectionChildPos = 0;
      currentSubId = null;
      subChildPos = 0;
      continue;
    }

    const isSubheading =
      /^[A-Z]\)\s+/.test(line) ||
      (!/^[•\-–\d]/.test(line) && !line.includes(':') && isLikelyHeading(line));

    if (isSubheading) {
      const id = crypto.randomUUID();
      const parentId = currentSectionId;
      blocks.push({
        id,
        parentId,
        position: parentId ? sectionChildPos++ : rootPosition++,
        content: line,
        collapsed: false,
      });
      currentSubId = id;
      subChildPos = 0;
      continue;
    }

    // Content / definition / bullet line
    const content = formatAsFlashcardIfApplicable(line);
    const parentId = currentSubId ?? currentSectionId;
    const position = currentSubId
      ? subChildPos++
      : currentSectionId
        ? sectionChildPos++
        : rootPosition++;

    blocks.push({
      id: crypto.randomUUID(),
      parentId,
      position,
      content,
      collapsed: false,
    });
  }

  if (blocks.length === 0) {
    blocks.push({
      id: crypto.randomUUID(),
      parentId: null,
      position: 0,
      content: '',
      collapsed: false,
    });
  }

  return { title, blocks };
}
