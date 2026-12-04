// ピラミッドソリティア ロジック（UI 非依存の純粋モジュール）
// 7段のピラミッド（28枚）から、合計13になるペア（Kは単独）を取り除く。
// カードは下段の2枚に覆われている間は使えない。
// 難易度は山札のリサイクル回数（無制限/3回/1回）。
export interface PyCard {
  suit: number; // 0:♠ 1:♥ 2:♦ 3:♣
  rank: number; // 1(A)..13(K)
}

export const PY_SUITS = ["♠", "♥", "♦", "♣"];
export const PY_RANK_LABELS = [
  "", "A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K",
];

export function pyIsRed(suit: number): boolean {
  return suit === 1 || suit === 2;
}

export function pyCardLabel(card: PyCard): string {
  return PY_RANK_LABELS[card.rank] + PY_SUITS[card.suit];
}

export interface PyDifficulty {
  id: string;
  label: string;
  /** 山札を捨て札から戻せる回数（Infinity = 無制限） */
  maxRecycles: number;
}

export const PY_DIFFICULTIES: PyDifficulty[] = [
  { id: "easy", label: "かんたん（リサイクル無制限）", maxRecycles: Infinity },
  { id: "normal", label: "ふつう（リサイクル3回）", maxRecycles: 3 },
  { id: "hard", label: "むずかしい（リサイクル1回）", maxRecycles: 1 },
];

export const PY_ROWS = 7;
export const PY_TOTAL = 28; // 1+2+...+7

/** (row, pos) → ピラミッド配列のインデックス */
export function pyIndex(row: number, pos: number): number {
  return (row * (row + 1)) / 2 + pos;
}

export function pyRowOf(index: number): number {
  let r = 0;
  while (pyIndex(r + 1, 0) <= index) r++;
  return r;
}

export interface PyState {
  /** 28枠（取り除いた枠は null） */
  pyramid: (PyCard | null)[];
  /** 山札（末尾が上） */
  stock: PyCard[];
  /** 捨て札（末尾が上、使えるのは一番上だけ） */
  waste: PyCard[];
  recyclesUsed: number;
  moves: number;
}

export function pyDeal(rng: () => number = Math.random): PyState {
  const deck: PyCard[] = [];
  for (let suit = 0; suit < 4; suit++) {
    for (let rank = 1; rank <= 13; rank++) deck.push({ suit, rank });
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return {
    pyramid: deck.slice(0, PY_TOTAL),
    stock: deck.slice(PY_TOTAL),
    waste: [],
    recyclesUsed: 0,
    moves: 0,
  };
}

function clone(s: PyState): PyState {
  return {
    pyramid: s.pyramid.slice(),
    stock: s.stock.slice(),
    waste: s.waste.slice(),
    recyclesUsed: s.recyclesUsed,
    moves: s.moves,
  };
}

/** そのカードが覆われていないか（最下段は常にフリー） */
export function isExposed(s: PyState, index: number): boolean {
  if (!s.pyramid[index]) return false;
  const row = pyRowOf(index);
  if (row === PY_ROWS - 1) return true;
  const belowLeft = pyIndex(row + 1, index - pyIndex(row, 0));
  const belowRight = belowLeft + 1;
  return s.pyramid[belowLeft] == null && s.pyramid[belowRight] == null;
}

export function wasteTop(s: PyState): PyCard | null {
  return s.waste.length ? s.waste[s.waste.length - 1] : null;
}

/** 取り除けるペアか（合計13） */
export function isPair13(a: PyCard, b: PyCard): boolean {
  return a.rank + b.rank === 13;
}

export type PyLoc = { type: "pyramid"; index: number } | { type: "waste" };

export function cardAt(s: PyState, loc: PyLoc): PyCard | null {
  if (loc.type === "waste") return wasteTop(s);
  return s.pyramid[loc.index];
}

/** その場所のカードが今取り除ける状態か */
export function isAvailable(s: PyState, loc: PyLoc): boolean {
  if (loc.type === "waste") return wasteTop(s) != null;
  return isExposed(s, loc.index);
}

function removeAt(s: PyState, loc: PyLoc): void {
  if (loc.type === "waste") s.waste.pop();
  else s.pyramid[loc.index] = null;
}

/** K を単独で取り除く。できなければ null */
export function removeKing(s: PyState, loc: PyLoc): PyState | null {
  const card = cardAt(s, loc);
  if (!card || card.rank !== 13 || !isAvailable(s, loc)) return null;
  const next = clone(s);
  removeAt(next, loc);
  next.moves++;
  return next;
}

/** 合計13のペアを取り除く。できなければ null */
export function removePair(s: PyState, a: PyLoc, b: PyLoc): PyState | null {
  if (a.type === "waste" && b.type === "waste") return null;
  if (a.type === "pyramid" && b.type === "pyramid" && a.index === b.index) return null;
  const ca = cardAt(s, a);
  const cb = cardAt(s, b);
  if (!ca || !cb || !isPair13(ca, cb)) return null;
  if (!isAvailable(s, a) || !isAvailable(s, b)) return null;
  const next = clone(s);
  removeAt(next, a);
  removeAt(next, b);
  next.moves++;
  return next;
}

/** 山札を1枚めくって捨て札に置く */
export function drawStock(s: PyState): PyState | null {
  if (s.stock.length === 0) return null;
  const next = clone(s);
  next.waste.push(next.stock.pop()!);
  next.moves++;
  return next;
}

export function canRecycle(s: PyState, diff: PyDifficulty): boolean {
  return s.stock.length === 0 && s.waste.length > 0 && s.recyclesUsed < diff.maxRecycles;
}

/** 捨て札を裏返して山札に戻す（順序はそのまま） */
export function recycle(s: PyState, diff: PyDifficulty): PyState | null {
  if (!canRecycle(s, diff)) return null;
  const next = clone(s);
  // waste[0] が最初にめくったカード。裏返すとそれが山札の一番上に戻る
  next.stock = next.waste.slice().reverse();
  next.waste = [];
  next.recyclesUsed++;
  next.moves++;
  return next;
}

export function remaining(s: PyState): number {
  return s.pyramid.filter((c) => c != null).length;
}

export function isWon(s: PyState): boolean {
  return remaining(s) === 0;
}

/** 取り除ける手（K単独 or 13ペア）が1つでもあるか */
export function hasAnyMove(s: PyState): boolean {
  const avail: PyCard[] = [];
  for (let i = 0; i < PY_TOTAL; i++) {
    if (isExposed(s, i)) avail.push(s.pyramid[i]!);
  }
  const wt = wasteTop(s);
  if (wt) avail.push(wt);
  for (const c of avail) if (c.rank === 13) return true;
  for (let i = 0; i < avail.length; i++) {
    for (let j = i + 1; j < avail.length; j++) {
      if (isPair13(avail[i], avail[j])) return true;
    }
  }
  return false;
}

export function isStuck(s: PyState, diff: PyDifficulty): boolean {
  if (isWon(s)) return false;
  if (s.stock.length > 0 || canRecycle(s, diff)) return false;
  return !hasAnyMove(s);
}
