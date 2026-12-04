// クロンダイク・ソリティア ロジック（UI 非依存の純粋モジュール）
// 場札は赤黒交互・降順に重ね、組札はスート別に A→K の昇順。
// 空の場札列には K のみ置ける。山札のめくり枚数とリサイクル回数が難易度。
export interface KdCard {
  suit: number; // 0:♠ 1:♥ 2:♦ 3:♣
  rank: number; // 1(A)..13(K)
  faceUp: boolean;
}

export const KD_SUITS = ["♠", "♥", "♦", "♣"];
export const KD_RANK_LABELS = [
  "", "A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K",
];

export function isRed(suit: number): boolean {
  return suit === 1 || suit === 2;
}

export function cardLabel(card: KdCard): string {
  return KD_RANK_LABELS[card.rank] + KD_SUITS[card.suit];
}

export interface KdDifficulty {
  id: string;
  label: string;
  drawCount: number;
  /** null は無制限 */
  recycleLimit: number | null;
}

export const KD_DIFFICULTIES: KdDifficulty[] = [
  { id: "easy", label: "かんたん（1枚めくり）", drawCount: 1, recycleLimit: null },
  { id: "normal", label: "ふつう（3枚めくり）", drawCount: 3, recycleLimit: null },
  { id: "hard", label: "むずかしい（3枚＋戻し3回まで）", drawCount: 3, recycleLimit: 3 },
];

export interface KdState {
  /** 山札（末尾が上） */
  stock: KdCard[];
  /** めくった札（末尾が上） */
  waste: KdCard[];
  /** 組札 4 山 */
  foundations: KdCard[][];
  /** 場札 7 列 */
  tableau: KdCard[][];
  recycles: number;
  moves: number;
}

export function createDeck(rng: () => number = Math.random): KdCard[] {
  const deck: KdCard[] = [];
  for (let suit = 0; suit < 4; suit++) {
    for (let rank = 1; rank <= 13; rank++) deck.push({ suit, rank, faceUp: false });
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export function deal(rng: () => number = Math.random): KdState {
  const deck = createDeck(rng);
  const tableau: KdCard[][] = [];
  let idx = 0;
  for (let col = 0; col < 7; col++) {
    const pile: KdCard[] = [];
    for (let k = 0; k <= col; k++) {
      const c = deck[idx++];
      pile.push({ ...c, faceUp: k === col });
    }
    tableau.push(pile);
  }
  const stock = deck.slice(idx).map((c) => ({ ...c, faceUp: false }));
  return {
    stock,
    waste: [],
    foundations: [[], [], [], []],
    tableau,
    recycles: 0,
    moves: 0,
  };
}

function clone(s: KdState): KdState {
  return {
    stock: s.stock.map((c) => ({ ...c })),
    waste: s.waste.map((c) => ({ ...c })),
    foundations: s.foundations.map((p) => p.map((c) => ({ ...c }))),
    tableau: s.tableau.map((p) => p.map((c) => ({ ...c }))),
    recycles: s.recycles,
    moves: s.moves,
  };
}

export function topOf(pile: KdCard[]): KdCard | null {
  return pile.length ? pile[pile.length - 1] : null;
}

/** 山札をめくる、または尽きていれば捨て札を山札に戻す。できなければ null */
export function drawOrRecycle(s: KdState, diff: KdDifficulty): KdState | null {
  if (s.stock.length > 0) {
    const next = clone(s);
    const n = Math.min(diff.drawCount, next.stock.length);
    for (let i = 0; i < n; i++) {
      const c = next.stock.pop()!;
      c.faceUp = true;
      next.waste.push(c);
    }
    next.moves++;
    return next;
  }
  if (s.waste.length > 0 && (diff.recycleLimit == null || s.recycles < diff.recycleLimit)) {
    const next = clone(s);
    next.stock = next.waste
      .slice()
      .reverse()
      .map((c) => ({ ...c, faceUp: false }));
    next.waste = [];
    next.recycles++;
    next.moves++;
    return next;
  }
  return null;
}

export function canDrawOrRecycle(s: KdState, diff: KdDifficulty): boolean {
  return (
    s.stock.length > 0 ||
    (s.waste.length > 0 &&
      (diff.recycleLimit == null || s.recycles < diff.recycleLimit))
  );
}

/** 場札列にカード（束の先頭）を置けるか。空列は K のみ */
export function canPlaceOnTableau(card: KdCard, target: KdCard | null): boolean {
  if (target == null) return card.rank === 13;
  if (!target.faceUp) return false;
  return isRed(card.suit) !== isRed(target.suit) && target.rank === card.rank + 1;
}

/** 組札に置けるか。空の組札は A のみ、以降は同スート昇順 */
export function canPlaceOnFoundation(card: KdCard, pile: KdCard[]): boolean {
  const top = topOf(pile);
  if (top == null) return card.rank === 1;
  return top.suit === card.suit && card.rank === top.rank + 1;
}

/** その組札がどのスート用か（未使用なら -1） */
export function foundationSuit(pile: KdCard[]): number {
  return pile.length ? pile[0].suit : -1;
}

/** card を置ける組札のインデックス（同スート用があればそこ、なければ空き）。なければ -1 */
export function foundationIndexFor(s: KdState, card: KdCard): number {
  let emptyIdx = -1;
  for (let i = 0; i < 4; i++) {
    const suit = foundationSuit(s.foundations[i]);
    if (suit === card.suit) {
      return canPlaceOnFoundation(card, s.foundations[i]) ? i : -1;
    }
    if (suit === -1 && emptyIdx === -1) emptyIdx = i;
  }
  if (card.rank === 1 && emptyIdx !== -1) return emptyIdx;
  return -1;
}

/** 場札の表向き部分が正しい並び（交互・降順）かどうか */
export function isValidRun(cards: KdCard[]): boolean {
  for (let i = 0; i < cards.length; i++) {
    if (!cards[i].faceUp) return false;
    if (i > 0) {
      const prev = cards[i - 1];
      const cur = cards[i];
      if (isRed(prev.suit) === isRed(cur.suit) || prev.rank !== cur.rank + 1) return false;
    }
  }
  return cards.length > 0;
}

/** 移動後に場札の先頭をめくる */
function flipTop(next: KdState, col: number): void {
  const top = topOf(next.tableau[col]);
  if (top && !top.faceUp) top.faceUp = true;
}

export function moveWasteToTableau(s: KdState, col: number): KdState | null {
  const card = topOf(s.waste);
  if (!card || !canPlaceOnTableau(card, topOf(s.tableau[col]))) return null;
  const next = clone(s);
  next.tableau[col].push(next.waste.pop()!);
  next.moves++;
  return next;
}

export function moveWasteToFoundation(s: KdState): KdState | null {
  const card = topOf(s.waste);
  if (!card) return null;
  const fi = foundationIndexFor(s, card);
  if (fi === -1) return null;
  const next = clone(s);
  next.foundations[fi].push(next.waste.pop()!);
  next.moves++;
  return next;
}

/** 場札 col の index 位置から末尾までの束を dest 列へ移す */
export function moveTableauToTableau(
  s: KdState, from: number, index: number, dest: number
): KdState | null {
  if (from === dest) return null;
  const pile = s.tableau[from];
  if (index < 0 || index >= pile.length) return null;
  const run = pile.slice(index);
  if (!isValidRun(run)) return null;
  if (!canPlaceOnTableau(run[0], topOf(s.tableau[dest]))) return null;
  const next = clone(s);
  const movedCards = next.tableau[from].splice(index);
  next.tableau[dest].push(...movedCards);
  flipTop(next, from);
  next.moves++;
  return next;
}

export function moveTableauToFoundation(s: KdState, col: number): KdState | null {
  const card = topOf(s.tableau[col]);
  if (!card || !card.faceUp) return null;
  const fi = foundationIndexFor(s, card);
  if (fi === -1) return null;
  const next = clone(s);
  next.foundations[fi].push(next.tableau[col].pop()!);
  flipTop(next, col);
  next.moves++;
  return next;
}

export function moveFoundationToTableau(s: KdState, fi: number, col: number): KdState | null {
  const card = topOf(s.foundations[fi]);
  if (!card || !canPlaceOnTableau(card, topOf(s.tableau[col]))) return null;
  const next = clone(s);
  next.tableau[col].push(next.foundations[fi].pop()!);
  next.moves++;
  return next;
}

/** 組札へ移せるカードを繰り返し自動で移す */
export function autoToFoundation(s: KdState): { state: KdState; moved: boolean } {
  let cur = s;
  let moved = false;
  for (let guard = 0; guard < 60; guard++) {
    const w = moveWasteToFoundation(cur);
    if (w) { cur = w; moved = true; continue; }
    let stepped = false;
    for (let col = 0; col < 7; col++) {
      const t = moveTableauToFoundation(cur, col);
      if (t) { cur = t; stepped = true; moved = true; break; }
    }
    if (!stepped) break;
  }
  return { state: cur, moved };
}

export interface KdHint {
  text: string;
}

/** 合法手の列挙（ヒントと手詰まり検出に使う）。山札操作は含まない */
export function legalMoves(s: KdState): KdHint[] {
  const hints: KdHint[] = [];
  const waste = topOf(s.waste);
  // 裏向きをめくれる場札→場札を最優先で列挙
  const scored: Array<{ score: number; text: string }> = [];
  if (waste) {
    const fi = foundationIndexFor(s, waste);
    if (fi !== -1) scored.push({ score: 30, text: `捨て札の ${cardLabel(waste)} を組札へ` });
    for (let col = 0; col < 7; col++) {
      if (canPlaceOnTableau(waste, topOf(s.tableau[col]))) {
        const t = topOf(s.tableau[col]);
        scored.push({
          score: 20,
          text: t
            ? `捨て札の ${cardLabel(waste)} を ${cardLabel(t)} の下へ`
            : `捨て札の ${cardLabel(waste)} を空の列へ`,
        });
      }
    }
  }
  for (let col = 0; col < 7; col++) {
    const pile = s.tableau[col];
    const top = topOf(pile);
    if (top && top.faceUp) {
      const fi = foundationIndexFor(s, top);
      if (fi !== -1) scored.push({ score: 30, text: `場札の ${cardLabel(top)} を組札へ` });
    }
    for (let i = 0; i < pile.length; i++) {
      if (!pile[i].faceUp) continue;
      const run = pile.slice(i);
      if (!isValidRun(run)) break;
      for (let dest = 0; dest < 7; dest++) {
        if (dest === col) continue;
        if (!canPlaceOnTableau(run[0], topOf(s.tableau[dest]))) continue;
        // 列全体を空列へ移すだけの手は進展がないので除外
        if (i === 0 && s.tableau[dest].length === 0) continue;
        const flips = i > 0 && !pile[i - 1].faceUp;
        const t = topOf(s.tableau[dest]);
        scored.push({
          score: flips ? 50 : 10,
          text: t
            ? `${cardLabel(run[0])} の束を ${cardLabel(t)} の下へ`
            : `${cardLabel(run[0])} の束を空の列へ`,
        });
      }
    }
  }
  for (let fi = 0; fi < 4; fi++) {
    const card = topOf(s.foundations[fi]);
    if (!card) continue;
    for (let col = 0; col < 7; col++) {
      if (canPlaceOnTableau(card, topOf(s.tableau[col]))) {
        const t = topOf(s.tableau[col]);
        scored.push({
          score: 5,
          text: t
            ? `組札の ${cardLabel(card)} を ${cardLabel(t)} の下へ戻す`
            : `組札の ${cardLabel(card)} を空の列へ戻す`,
        });
      }
    }
  }
  scored.sort((a, b) => b.score - a.score);
  for (const m of scored) hints.push({ text: m.text });
  return hints;
}

export function findHint(s: KdState): KdHint | null {
  const moves = legalMoves(s);
  return moves.length ? moves[0] : null;
}

/** 山札も回せず、合法手もなければ手詰まり */
export function isStuck(s: KdState, diff: KdDifficulty): boolean {
  if (isWon(s)) return false;
  return !canDrawOrRecycle(s, diff) && legalMoves(s).length === 0;
}

export function isWon(s: KdState): boolean {
  return s.foundations.reduce((sum, p) => sum + p.length, 0) === 52;
}

export function foundationCount(s: KdState): number {
  return s.foundations.reduce((sum, p) => sum + p.length, 0);
}
