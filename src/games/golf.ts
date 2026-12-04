// ゴルフソリティア ロジック（UI 非依存の純粋モジュール）
// 7列×5枚の場札を、捨て札の ±1 のランクで重ねて全部はけるか挑戦する。
// 難易度は K・A のラップ可否と山札枚数の組み合わせ。
export interface GfCard {
  suit: number; // 0:♠ 1:♥ 2:♦ 3:♣
  rank: number; // 1(A)..13(K)
}

export const GF_SUITS = ["♠", "♥", "♦", "♣"];
export const GF_RANK_LABELS = [
  "", "A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K",
];

export function gfIsRed(suit: number): boolean {
  return suit === 1 || suit === 2;
}

export function gfCardLabel(card: GfCard): string {
  return GF_RANK_LABELS[card.rank] + GF_SUITS[card.suit];
}

export interface GfDifficulty {
  id: string;
  label: string;
  /** K と A をつなげられるか（Q→K→A→2 のラップ） */
  wrap: boolean;
  /** 山札の枚数（場札35枚を除いた残りから使う） */
  stockCount: number;
}

export const GF_DIFFICULTIES: GfDifficulty[] = [
  { id: "easy", label: "かんたん（ラップあり・山札17）", wrap: true, stockCount: 17 },
  { id: "normal", label: "ふつう（ラップなし・山札17）", wrap: false, stockCount: 17 },
  { id: "hard", label: "むずかしい（ラップなし・山札13）", wrap: false, stockCount: 13 },
];

export const GF_COLS = 7;
export const GF_ROWS = 5;
export const GF_TABLEAU_TOTAL = GF_COLS * GF_ROWS; // 35

export interface GfState {
  /** 場札7列（末尾が上＝使えるカード） */
  tableau: GfCard[][];
  /** 山札（末尾が上） */
  stock: GfCard[];
  /** 捨て札（末尾が上） */
  waste: GfCard[];
  moves: number;
}

export function gfDeal(diff: GfDifficulty, rng: () => number = Math.random): GfState {
  const deck: GfCard[] = [];
  for (let suit = 0; suit < 4; suit++) {
    for (let rank = 1; rank <= 13; rank++) deck.push({ suit, rank });
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  const tableau: GfCard[][] = Array.from({ length: GF_COLS }, () => []);
  for (let n = 0; n < GF_TABLEAU_TOTAL; n++) {
    tableau[n % GF_COLS].push(deck[n]);
  }
  // 山札は deck の続きから stockCount 枚。余りはこのゲームでは使わない
  const stock = deck.slice(GF_TABLEAU_TOTAL, GF_TABLEAU_TOTAL + diff.stockCount);
  return { tableau, stock, waste: [], moves: 0 };
}

function clone(s: GfState): GfState {
  return {
    tableau: s.tableau.map((p) => p.slice()),
    stock: s.stock.slice(),
    waste: s.waste.slice(),
    moves: s.moves,
  };
}

export function topOf(pile: GfCard[]): GfCard | null {
  return pile.length ? pile[pile.length - 1] : null;
}

export function wasteTop(s: GfState): GfCard | null {
  return topOf(s.waste);
}

/** 場札カードを捨て札の上に重ねられるか（±1、難易度によりラップ可） */
export function canPlayOn(card: GfCard, s: GfState, diff: GfDifficulty): boolean {
  const top = wasteTop(s);
  if (!top) return false;
  const d = Math.abs(card.rank - top.rank);
  if (d === 1) return true;
  return diff.wrap && d === 12; // A(1) と K(13)
}

/** 列の一番上を捨て札へ重ねる */
export function playFromColumn(s: GfState, col: number, diff: GfDifficulty): GfState | null {
  const card = topOf(s.tableau[col]);
  if (!card || !canPlayOn(card, s, diff)) return null;
  const next = clone(s);
  next.waste.push(next.tableau[col].pop()!);
  next.moves++;
  return next;
}

/** 山札を1枚めくって捨て札に置く */
export function drawStock(s: GfState): GfState | null {
  if (s.stock.length === 0) return null;
  const next = clone(s);
  next.waste.push(next.stock.pop()!);
  next.moves++;
  return next;
}

export function tableauRemaining(s: GfState): number {
  return s.tableau.reduce((sum, p) => sum + p.length, 0);
}

export function clearedCount(s: GfState): number {
  return GF_TABLEAU_TOTAL - tableauRemaining(s);
}

export function isWon(s: GfState): boolean {
  return tableauRemaining(s) === 0;
}

/** どれか1列でも捨て札に重ねられるか */
export function hasPlayable(s: GfState, diff: GfDifficulty): boolean {
  for (let col = 0; col < GF_COLS; col++) {
    const card = topOf(s.tableau[col]);
    if (card && canPlayOn(card, s, diff)) return true;
  }
  return false;
}

export function isStuck(s: GfState, diff: GfDifficulty): boolean {
  if (isWon(s)) return false;
  return s.stock.length === 0 && !hasPlayable(s, diff);
}
