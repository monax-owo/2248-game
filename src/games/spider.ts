// スパイダーソリティア ロジック（UI 非依存の純粋モジュール）
// 104枚使用。難易度はスート数（1/2/4種）。
// 同スートの降順列だけ束で動かせる。配置先はランクが1つ上なら何でもよい。
// 同スート K→A がそろうと回収。空列には何でも置ける。
export interface SpCard {
  suit: number; // 0:♠ 1:♥ 2:♦ 3:♣
  rank: number; // 1(A)..13(K)
  faceUp: boolean;
}

export const SP_SUITS = ["♠", "♥", "♦", "♣"];
export const SP_RANK_LABELS = [
  "", "A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K",
];

export function spIsRed(suit: number): boolean {
  return suit === 1 || suit === 2;
}

export function spCardLabel(card: SpCard): string {
  return SP_RANK_LABELS[card.rank] + SP_SUITS[card.suit];
}

export interface SpDifficulty {
  id: string;
  label: string;
  suits: number;
}

export const SP_DIFFICULTIES: SpDifficulty[] = [
  { id: "easy", label: "かんたん（1スート）", suits: 1 },
  { id: "normal", label: "ふつう（2スート）", suits: 2 },
  { id: "hard", label: "むずかしい（4スート）", suits: 4 },
];

export interface SpState {
  tableau: SpCard[][]; // 10列
  /** 配布用の山（10枚ずつ5山、末尾が次の配布） */
  stock: SpCard[][];
  completed: number;
  moves: number;
}

/** 難易度に応じた104枚を作る（1スート=8セット、2スート=4セットずつ、4スート=2セットずつ） */
export function createCards(diff: SpDifficulty, rng: () => number = Math.random): SpCard[] {
  const cards: SpCard[] = [];
  const setsPerSuit = 8 / diff.suits;
  for (let suit = 0; suit < diff.suits; suit++) {
    for (let set = 0; set < setsPerSuit; set++) {
      for (let rank = 1; rank <= 13; rank++) cards.push({ suit, rank, faceUp: false });
    }
  }
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}

export function spDeal(diff: SpDifficulty, rng: () => number = Math.random): SpState {
  const cards = createCards(diff, rng);
  const tableau: SpCard[][] = [];
  let idx = 0;
  for (let col = 0; col < 10; col++) {
    const n = col < 4 ? 6 : 5;
    const pile: SpCard[] = [];
    for (let k = 0; k < n; k++) {
      pile.push({ ...cards[idx++], faceUp: k === n - 1 });
    }
    tableau.push(pile);
  }
  const stock: SpCard[][] = [];
  for (let g = 0; g < 5; g++) {
    stock.push(cards.slice(idx, idx + 10).map((c) => ({ ...c, faceUp: false })));
    idx += 10;
  }
  return { tableau, stock, completed: 0, moves: 0 };
}

function clone(s: SpState): SpState {
  return {
    tableau: s.tableau.map((p) => p.map((c) => ({ ...c }))),
    stock: s.stock.map((g) => g.map((c) => ({ ...c }))),
    completed: s.completed,
    moves: s.moves,
  };
}

export function spTop(pile: SpCard[]): SpCard | null {
  return pile.length ? pile[pile.length - 1] : null;
}

/** カード列が「同スート・連続降順・全表向き」かどうか（一緒に動かせる束） */
export function isMovableRun(cards: SpCard[]): boolean {
  if (cards.length === 0) return false;
  for (let i = 0; i < cards.length; i++) {
    if (!cards[i].faceUp) return false;
    if (i > 0) {
      if (cards[i].suit !== cards[0].suit) return false;
      if (cards[i].rank !== cards[0].rank - i) return false;
    }
  }
  return true;
}

/** 列 col の index から末尾までが動かせる束かどうか */
export function canTakeFrom(s: SpState, col: number, index: number): boolean {
  const pile = s.tableau[col];
  if (index < 0 || index >= pile.length) return false;
  return isMovableRun(pile.slice(index));
}

/** 束の先頭カードを列 dest に置けるか（空列は何でも可、通常はランク+1） */
export function canPlace(card: SpCard, destPile: SpCard[]): boolean {
  const top = spTop(destPile);
  if (top == null) return true;
  return top.faceUp && top.rank === card.rank + 1;
}

function flipTop(next: SpState, col: number): void {
  const top = spTop(next.tableau[col]);
  if (top && !top.faceUp) top.faceUp = true;
}

/** 同スート K→A の完成列を回収する（あれば繰り返し） */
function collectCompleted(next: SpState): void {
  let changed = true;
  while (changed) {
    changed = false;
    for (let col = 0; col < 10; col++) {
      const pile = next.tableau[col];
      if (pile.length < 13) continue;
      const run = pile.slice(pile.length - 13);
      if (
        run[0].rank === 13 &&
        isMovableRun(run) &&
        run[12].rank === 1
      ) {
        pile.splice(pile.length - 13, 13);
        next.completed++;
        flipTop(next, col);
        changed = true;
      }
    }
  }
}

export function moveRun(s: SpState, from: number, index: number, dest: number): SpState | null {
  if (from === dest) return null;
  if (!canTakeFrom(s, from, index)) return null;
  const run = s.tableau[from].slice(index);
  if (!canPlace(run[0], s.tableau[dest])) return null;
  const next = clone(s);
  const movedCards = next.tableau[from].splice(index);
  next.tableau[dest].push(...movedCards);
  flipTop(next, from);
  collectCompleted(next);
  next.moves++;
  return next;
}

/** ストックから各列に1枚ずつ配る。空列がある、またはストックが尽きたら null */
export function dealRow(s: SpState): SpState | null {
  if (s.stock.length === 0) return null;
  if (s.tableau.some((p) => p.length === 0)) return null;
  const next = clone(s);
  const group = next.stock.pop()!;
  for (let col = 0; col < 10; col++) {
    next.tableau[col].push({ ...group[col], faceUp: true });
  }
  collectCompleted(next);
  next.moves++;
  return next;
}

/** 動かせる手が1つでもあるか（手詰まり検出用） */
export function hasAnyMove(s: SpState): boolean {
  if (s.stock.length > 0 && s.tableau.every((p) => p.length > 0)) return true;
  for (let from = 0; from < 10; from++) {
    const pile = s.tableau[from];
    for (let i = 0; i < pile.length; i++) {
      if (!canTakeFrom(s, from, i)) continue;
      for (let dest = 0; dest < 10; dest++) {
        if (dest === from) continue;
        // 列全体を空列へ移すだけの手は進展なしとして数えない
        if (i === 0 && s.tableau[dest].length === 0) continue;
        if (canPlace(pile[i], s.tableau[dest])) return true;
      }
    }
  }
  return false;
}

export function isWon(s: SpState): boolean {
  return s.completed >= 8;
}

export function isStuck(s: SpState): boolean {
  return !isWon(s) && !hasAnyMove(s);
}
