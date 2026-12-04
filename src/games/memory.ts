// 神経衰弱 ロジック（UI 非依存の純粋モジュール）
// カードは値 1..pairs が2枚ずつのデッキ。同値2枚でペア成立。
export interface MmDifficulty {
  id: string;
  label: string;
  pairs: number;
  cols: number;
}

export const MM_DIFFICULTIES: MmDifficulty[] = [
  { id: "easy", label: "かんたん（6ペア）", pairs: 6, cols: 4 },
  { id: "normal", label: "ふつう（8ペア）", pairs: 8, cols: 4 },
  { id: "hard", label: "むずかしい（12ペア）", pairs: 12, cols: 6 },
];

/* カードの絵柄（値に対応する記号） */
export const MM_GLYPHS = [
  "●", "▲", "■", "◆", "★", "♥", "♦", "♣", "♠", "☀", "☾", "✿",
];

/* 値 1..pairs が2枚ずつのデッキを作ってシャッフルする */
export function createDeck(pairs: number, rng: () => number = Math.random): number[] {
  const deck: number[] = [];
  for (let v = 1; v <= pairs; v++) deck.push(v, v);
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export function isPair(a: number, b: number): boolean {
  return a === b;
}

/* matched（ペア成立したインデックス集合）から進捗を数える */
export function matchedPairs(matched: ReadonlySet<number>, pairs: number): number {
  return Math.floor(matched.size / 2);
}

export function isCleared(matched: ReadonlySet<number>, pairs: number): boolean {
  return matched.size === pairs * 2;
}
