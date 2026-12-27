export type CardType = 'bi-fwd' | 'bi-bwd' | 'fwd' | 'bwd' | 'cloze';

export type Rating = 1 | 2 | 3 | 4; // 1: Otra vez, 2: Difícil, 3: Bien, 4: Fácil

export interface DocumentRecord {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  cardCount?: number;
  dueCount?: number;
}

export interface BlockRecord {
  id: string;
  documentId: string;
  parentId: string | null;
  position: number;
  content: string;
  collapsed: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CardRecord {
  id: string;
  blockId: string;
  documentId: string;
  documentTitle?: string;
  cardKey: string;
  cardType: CardType;
  front: string;
  back: string;
  contextPath: string;
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
  dueAt: string;
  lastReviewedAt: string | null;
  createdAt: string;
}

export interface ParsedCardSpec {
  cardKey: string;
  cardType: CardType;
  front: string;
  back: string;
}

export interface DailyActivity {
  date: string; // YYYY-MM-DD
  label: string; // e.g. Lun
  count: number;
}

export interface DocumentDeckSummary {
  documentId: string;
  title: string;
  totalCards: number;
  dueCards: number;
  masteredCards: number;
}

export interface DashboardStats {
  totalCards: number;
  dueToday: number;
  reviewedToday: number;
  masteredCards: number;
  streakDays: number;
  weeklyActivity: DailyActivity[];
  decks: DocumentDeckSummary[];
}
