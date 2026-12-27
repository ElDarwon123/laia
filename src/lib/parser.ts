import type { CardRecord, ParsedCardSpec, Rating } from './types';

/**
 * Parses a RemNote-style block line into zero or more flashcard specifications.
 * Supported syntax:
 * - `Front :: Back` -> 2 bidirectional cards (bi-fwd, bi-bwd)
 * - `Front >> Back` -> 1 forward card (fwd)
 * - `Back << Front` -> 1 backward card (bwd)
 * - `Text {{cloze}} more` -> 1 cloze card per {{...}} group
 */
export function parseBlockFlashcards(rawContent: string): ParsedCardSpec[] {
  const content = rawContent.trim();
  if (!content) return [];

  const specs: ParsedCardSpec[] = [];

  // 1. Check Cloze deletions {{...}}
  const clozeRegex = /\{\{([^{}]+)\}\}/g;
  const clozeMatches = [...content.matchAll(clozeRegex)];
  if (clozeMatches.length > 0) {
    clozeMatches.forEach((match, idx) => {
      const answer = match[1].trim();
      if (!answer) return;
      // Replace only the i-th cloze with [...] and unwrap other clozes to plain text
      let currentIdx = 0;
      const front = content.replace(clozeRegex, (_full, inner: string) => {
        const isTarget = currentIdx === idx;
        currentIdx += 1;
        return isTarget ? '[...]' : inner.trim();
      });
      specs.push({
        cardKey: `cloze-${idx}`,
        cardType: 'cloze',
        front,
        back: answer,
      });
    });
    return specs;
  }

  // 2. Bidirectional separator `::`
  const biIndex = content.indexOf('::');
  if (biIndex !== -1) {
    const left = content.slice(0, biIndex).trim();
    const right = content.slice(biIndex + 2).trim();
    if (left && right) {
      specs.push({
        cardKey: 'bi-fwd',
        cardType: 'bi-fwd',
        front: left,
        back: right,
      });
      specs.push({
        cardKey: 'bi-bwd',
        cardType: 'bi-bwd',
        front: right,
        back: left,
      });
    }
    return specs;
  }

  // 3. Forward separator `>>`
  const fwdIndex = content.indexOf('>>');
  if (fwdIndex !== -1) {
    const left = content.slice(0, fwdIndex).trim();
    const right = content.slice(fwdIndex + 2).trim();
    if (left && right) {
      specs.push({
        cardKey: 'fwd',
        cardType: 'fwd',
        front: left,
        back: right,
      });
    }
    return specs;
  }

  // 4. Backward separator `<<`
  const bwdIndex = content.indexOf('<<');
  if (bwdIndex !== -1) {
    const left = content.slice(0, bwdIndex).trim();
    const right = content.slice(bwdIndex + 2).trim();
    if (left && right) {
      specs.push({
        cardKey: 'bwd',
        cardType: 'bwd',
        front: right,
        back: left,
      });
    }
    return specs;
  }

  return specs;
}

export interface Sm2Result {
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
  dueAt: string;
  displayInterval: string;
}

/**
 * Computes the next SM-2 scheduling state for a card given a 1..4 rating.
 */
export function computeSm2(
  card: Pick<CardRecord, 'easeFactor' | 'intervalDays' | 'repetitions'>,
  rating: Rating,
  now: Date = new Date()
): Sm2Result {
  let easeFactor = card.easeFactor;
  let intervalDays = card.intervalDays;
  let repetitions = card.repetitions;

  if (rating === 1) {
    // Again: reset repetitions, review again in 10 minutes
    repetitions = 0;
    intervalDays = 0;
    easeFactor = Math.max(1.3, easeFactor - 0.2);
    const dueDate = new Date(now.getTime() + 10 * 60 * 1000);
    return {
      easeFactor,
      intervalDays,
      repetitions,
      dueAt: dueDate.toISOString(),
      displayInterval: '10m',
    };
  }

  if (rating === 2) {
    // Hard
    easeFactor = Math.max(1.3, easeFactor - 0.15);
    if (repetitions === 0) {
      intervalDays = 1;
    } else {
      intervalDays = Math.max(1, Math.round(intervalDays * 1.2));
    }
    repetitions += 1;
  } else if (rating === 3) {
    // Good
    if (repetitions === 0) {
      intervalDays = 1;
    } else if (repetitions === 1) {
      intervalDays = 6;
    } else {
      intervalDays = Math.round(intervalDays * easeFactor);
    }
    repetitions += 1;
  } else {
    // Easy (rating === 4)
    easeFactor = easeFactor + 0.15;
    if (repetitions === 0) {
      intervalDays = 4;
    } else if (repetitions === 1) {
      intervalDays = 8;
    } else {
      intervalDays = Math.round(intervalDays * easeFactor * 1.3);
    }
    repetitions += 1;
  }

  const dueDate = new Date(now.getTime() + intervalDays * 24 * 60 * 60 * 1000);
  return {
    easeFactor,
    intervalDays,
    repetitions,
    dueAt: dueDate.toISOString(),
    displayInterval: formatInterval(intervalDays),
  };
}

export function formatInterval(days: number): string {
  if (days <= 0) return '10m';
  if (days === 1) return '1d';
  if (days < 30) return `${days}d`;
  const months = Math.round(days / 30);
  if (months < 12) return `${months}mes`;
  const years = (days / 365).toFixed(1);
  return `${years}a`;
}

export function previewIntervals(
  card: Pick<CardRecord, 'easeFactor' | 'intervalDays' | 'repetitions'>
): Record<Rating, string> {
  return {
    1: computeSm2(card, 1).displayInterval,
    2: computeSm2(card, 2).displayInterval,
    3: computeSm2(card, 3).displayInterval,
    4: computeSm2(card, 4).displayInterval,
  };
}
