// フリーセル ロジック（UI 非依存の純粋モジュール）
// 全カード表向き。場札は赤黒交互・降順、ホームセルはスート別 A→K。
// 難易度は使えるフリーセルの数（4/3/2）。
// 一度に動かせる枚数は (1 + 空きフリーセル) × 2^(空き列) で決まる。
export interface FcCard {
  suit: number; // 0:♠ 1:♥ 2:♦ 3:♣
  rank: number; // 1(A)..13(K)
}

export const FC_SUITS = ["♠", "♥", "♦", "♣"];
export const FC_RANK_LABELS = [
  "", "A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K",
];

export function fcIsRed(suit: number): boolean {
  return suit === 1 || suit === 2;
}

export function fcCardLabel(card: FcCard): string {
  return FC_RANK_LABELS[card.rank] + FC_SUITS[card.suit];
}

export interface FcDifficulty {
  id: string;
  label: string;
  /** 使用できるフリーセルの数 */
  freeCells: number;
}

export const FC_DIFFICULTIES: FcDifficulty[] = [
  { id: "easy", label: "かんたん（フリーセル4）", freeCells: 4 },
  { id: "normal", label: "ふつう（フリーセル3）", freeCells: 3 },
  { id: "hard", label: "むずかしい（フリーセル2）", freeCells: 2 },
];

export interface FcState {
  /** フリーセル 4 枠（難易度で使える枠が変わる） */
  freecells: (FcCard | null)[];
  /** ホームセル 4 山 */
  foundations: FcCard[][];
  /** 場札 8 列 */
  tableau: FcCard[][];
  moves: number;
}

export function fcDeal(rng: () => number = Math.random): FcState {
  const deck: FcCard[] = [];
  for (let suit = 0; suit < 4; suit++) {
    for (let rank = 1; rank <= 13; rank++) deck.push({ suit, rank });
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  const tableau: FcCard[][] = Array.from({ length: 8 }, () => []);
  deck.forEach((c, i) => tableau[i % 8].push(c));
  return {
    freecells: [null, null, null, null],
    foundations: [[], [], [], []],
    tableau,
    moves: 0,
  };
}

function clone(s: FcState): FcState {
  return {
    freecells: s.freecells.slice(),
    foundations: s.foundations.map((p) => p.slice()),
    tableau: s.tableau.map((p) => p.slice()),
    moves: s.moves,
  };
}

export function fcTop(pile: FcCard[]): FcCard | null {
  return pile.length ? pile[pile.length - 1] : null;
}

/** 使えるフリーセルのうち空いている数 */
export function emptyFreeCells(s: FcState, diff: FcDifficulty): number {
  let n = 0;
  for (let i = 0; i < diff.freeCells; i++) if (s.freecells[i] == null) n++;
  return n;
}

export function emptyColumns(s: FcState): number {
  return s.tableau.filter((p) => p.length === 0).length;
}

/**
 * 一度に動かせる最大枚数。
 * (1 + 空きフリーセル) × 2^(空き列)。移動先が空き列のときはその列を数えない。
 */
export function maxMoveCount(s: FcState, diff: FcDifficulty, toEmptyColumn = false): number {
  const free = emptyFreeCells(s, diff);
  let cols = emptyColumns(s);
  if (toEmptyColumn && cols > 0) cols--;
  return (1 + free) * Math.pow(2, cols);
}

/** 場札に置けるか（空列はなんでも可、通常は赤黒交互・降順） */
export function canPlaceOnTableau(card: FcCard, target: FcCard | null): boolean {
  if (target == null) return true;
  return fcIsRed(card.suit) !== fcIsRed(target.suit) && target.rank === card.rank + 1;
}

export function canPlaceOnFoundation(card: FcCard, pile: FcCard[]): boolean {
  const top = fcTop(pile);
  if (top == null) return card.rank === 1;
  return top.suit === card.suit && card.rank === top.rank + 1;
}

export function foundationIndexFor(s: FcState, card: FcCard): number {
  let emptyIdx = -1;
  for (let i = 0; i < 4; i++) {
    const pile = s.foundations[i];
    if (pile.length && pile[0].suit === card.suit) {
      return canPlaceOnFoundation(card, pile) ? i : -1;
    }
    if (!pile.length && emptyIdx === -1) emptyIdx = i;
  }
  return card.rank === 1 ? emptyIdx : -1;
}

/** 赤黒交互・降順の正しい並びかどうか */
export function isValidSequence(cards: FcCard[]): boolean {
  if (cards.length === 0) return false;
  for (let i = 1; i < cards.length; i++) {
    if (fcIsRed(cards[i].suit) === fcIsRed(cards[i - 1].suit)) return false;
    if (cards[i].rank !== cards[i - 1].rank - 1) return false;
  }
  return true;
}

export function moveTableauToFreecell(s: FcState, col: number, diff: FcDifficulty): FcState | null {
  const card = fcTop(s.tableau[col]);
  if (!card) return null;
  let slot = -1;
  for (let i = 0; i < diff.freeCells; i++) {
    if (s.freecells[i] == null) { slot = i; break; }
  }
  if (slot === -1) return null;
  const next = clone(s);
  next.freecells[slot] = next.tableau[col].pop()!;
  next.moves++;
  return next;
}

export function moveFreecellToTableau(s: FcState, slot: number, col: number): FcState | null {
  const card = s.freecells[slot];
  if (!card || !canPlaceOnTableau(card, fcTop(s.tableau[col]))) return null;
  const next = clone(s);
  next.tableau[col].push(next.freecells[slot]!);
  next.freecells[slot] = null;
  next.moves++;
  return next;
}

export function moveFreecellToFoundation(s: FcState, slot: number): FcState | null {
  const card = s.freecells[slot];
  if (!card) return null;
  const fi = foundationIndexFor(s, card);
  if (fi === -1) return null;
  const next = clone(s);
  next.foundations[fi].push(next.freecells[slot]!);
  next.freecells[slot] = null;
  next.moves++;
  return next;
}

export function moveTableauToTableau(
  s: FcState, from: number, index: number, dest: number, diff: FcDifficulty
): FcState | null {
  if (from === dest) return null;
  const pile = s.tableau[from];
  if (index < 0 || index >= pile.length) return null;
  const run = pile.slice(index);
  if (!isValidSequence(run)) return null;
  const toEmpty = s.tableau[dest].length === 0;
  if (run.length > maxMoveCount(s, diff, toEmpty)) return null;
  if (!canPlaceOnTableau(run[0], fcTop(s.tableau[dest]))) return null;
  const next = clone(s);
  const movedCards = next.tableau[from].splice(index);
  next.tableau[dest].push(...movedCards);
  next.moves++;
  return next;
}

export function moveTableauToFoundation(s: FcState, col: number): FcState | null {
  const card = fcTop(s.tableau[col]);
  if (!card) return null;
  const fi = foundationIndexFor(s, card);
  if (fi === -1) return null;
  const next = clone(s);
  next.foundations[fi].push(next.tableau[col].pop()!);
  next.moves++;
  return next;
}

export function moveFoundationToTableau(s: FcState, fi: number, col: number): FcState | null {
  const card = fcTop(s.foundations[fi]);
  if (!card || !canPlaceOnTableau(card, fcTop(s.tableau[col]))) return null;
  const next = clone(s);
  next.tableau[col].push(next.foundations[fi].pop()!);
  next.moves++;
  return next;
}

/** ホームセルへ移せるカードを繰り返し自動で移す */
export function fcAutoToFoundation(s: FcState): { state: FcState; moved: boolean } {
  let cur = s;
  let moved = false;
  for (let guard = 0; guard < 60; guard++) {
    let stepped = false;
    for (let slot = 0; slot < 4; slot++) {
      const t = moveFreecellToFoundation(cur, slot);
      if (t) { cur = t; stepped = true; moved = true; break; }
    }
    if (stepped) continue;
    for (let col = 0; col < 8; col++) {
      const t = moveTableauToFoundation(cur, col);
      if (t) { cur = t; stepped = true; moved = true; break; }
    }
    if (!stepped) break;
  }
  return { state: cur, moved };
}

/** 合法手が1つでもあるか（手詰まり検出用） */
export function hasAnyMove(s: FcState, diff: FcDifficulty): boolean {
  // ホームセルへ移せる
  for (let slot = 0; slot < 4; slot++) {
    if (s.freecells[slot] && foundationIndexFor(s, s.freecells[slot]!) !== -1) return true;
  }
  for (let col = 0; col < 8; col++) {
    if (fcTop(s.tableau[col]) && moveTableauToFoundation(s, col)) return true;
  }
  // フリーセルへ逃がせる
  if (emptyFreeCells(s, diff) > 0 && s.tableau.some((p) => p.length > 0)) return true;
  // フリーセル→場札
  for (let slot = 0; slot < 4; slot++) {
    const card = s.freecells[slot];
    if (!card) continue;
    for (let col = 0; col < 8; col++) {
      if (canPlaceOnTableau(card, fcTop(s.tableau[col]))) return true;
    }
  }
  // 場札→場札
  for (let from = 0; from < 8; from++) {
    const pile = s.tableau[from];
    for (let i = 0; i < pile.length; i++) {
      if (!isValidSequence(pile.slice(i))) break;
      for (let dest = 0; dest < 8; dest++) {
        if (dest === from) continue;
        if (i === 0 && s.tableau[dest].length === 0) continue; // 列の空列移動は無意味
        if (moveTableauToTableau(s, from, i, dest, diff)) return true;
      }
    }
  }
  return false;
}

export function isWon(s: FcState): boolean {
  return s.foundations.reduce((sum, p) => sum + p.length, 0) === 52;
}

export function isStuck(s: FcState, diff: FcDifficulty): boolean {
  return !isWon(s) && !hasAnyMove(s, diff);
}

export function homeCount(s: FcState): number {
  return s.foundations.reduce((sum, p) => sum + p.length, 0);
}
