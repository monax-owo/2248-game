// ワードル風 単語当て ロジック（UI 非依存の純粋モジュール）
// 単語リストはコード内蔵（外部通信なし）。
// 難易度 = 文字数（4 / 5 / 6）。推測は最大6回。
export interface WdDifficulty {
  id: string;
  label: string;
  len: number;
}

export const WD_DIFFICULTIES: WdDifficulty[] = [
  { id: "len4", label: "かんたん 4文字", len: 4 },
  { id: "len5", label: "ふつう 5文字", len: 5 },
  { id: "len6", label: "むずかしい 6文字", len: 6 },
];

export const WD_MAX_GUESSES = 6;

export const WD_ANSWERS: Record<number, string[]> = {
  4: [
    "able", "acid", "aged", "also", "area", "army", "away", "baby", "back", "ball",
    "band", "bank", "base", "bath", "bear", "beat", "beer", "bell", "belt", "best",
    "bill", "bird", "blow", "blue", "boat", "body", "book", "born", "both", "bulk",
    "burn", "busy", "cake", "call", "calm", "camp", "card", "care", "case", "cash",
  ],
  5: [
    "about", "above", "actor", "acute", "admit", "adopt", "adult", "after", "again", "agent",
    "agree", "ahead", "alarm", "album", "alert", "alike", "alive", "allow", "alone", "along",
    "alter", "among", "anger", "angle", "angry", "apart", "apple", "apply", "arena", "argue",
    "arise", "armor", "array", "arrow", "aside", "asset", "audio", "audit", "avoid", "award",
    "aware", "bacon", "badge", "bagel", "basic", "basil", "basin", "basis",
  ],
  6: [
    "abroad", "accept", "access", "across", "action", "active", "advice", "advise", "affair", "affect",
    "afford", "afraid", "agency", "agenda", "almost", "amount", "animal", "answer", "anyone", "appeal",
    "appear", "around", "arrive", "artist", "aspect", "assign", "assist", "assume", "attach", "attack",
    "attend", "author", "autumn", "avenue", "banana", "banner", "barely", "basket", "battle", "beauty",
    "become", "before", "behind", "belief", "belong", "beyond", "border", "borrow",
  ],
};

/* 推測として受理する追加単語（答え候補以外） */
export const WD_EXTRA_GUESSES: Record<number, string[]> = {
  4: [
    "aqua", "arch", "axis", "bold", "bolt", "bone", "bowl", "bulk", "cafe", "cage",
    "coin", "cold", "cook", "cool", "corn", "cost", "crew", "crop", "cute", "dark",
    "dawn", "deal", "dear", "deck", "deep", "deer", "desk", "dial", "dice", "diet",
    "dirt", "dish", "disk", "dive", "dock", "doll", "dome", "done", "door", "dose",
  ],
  5: [
    "abide", "abode", "abuse", "acorn", "acrid", "adept", "admin", "adobe", "adore", "adorn",
    "aegis", "aerie", "affix", "agile", "aging", "aglow", "agony", "agree", "aides", "aimed",
    "aisle", "algae", "alibi", "alien", "align", "alley", "allot", "alloy", "aloft", "aloha",
    "aloud", "alpha", "altar", "altho", "alumna", "always", "amass", "amaze", "amber", "amble",
  ],
  6: [
    "abacus", "abandon", "ability", "abolish", "abound", "abrasive", "absence", "absorb", "absurd", "abundant",
    "academy", "accent", "acclaim", "account", "accuse", "achieve", "acidic", "acquire", "acquit", "actress",
    "actually", "adaptor", "address", "adhere", "adjacent", "adjoin", "adjust", "admire", "admission", "adopted",
  ],
};

const guessSets = new Map<number, Set<string>>();
function guessSet(len: number): Set<string> {
  let s = guessSets.get(len);
  if (!s) {
    s = new Set([...(WD_ANSWERS[len] ?? []), ...(WD_EXTRA_GUESSES[len] ?? [])]);
    guessSets.set(len, s);
  }
  return s;
}

export function isValidGuess(word: string): boolean {
  return guessSet(word.length).has(word.toLowerCase());
}

export function pickAnswer(len: number, rng: () => number = Math.random): string {
  const list = WD_ANSWERS[len];
  return list[Math.floor(rng() * list.length)];
}

export type WdMark = "correct" | "present" | "absent";

/**
 * 推測を評価する。重複文字は本家ルールどおり:
 * まず位置一致（correct）を確定し、残りの出現回数の中で present を割り当てる。
 */
export function evaluateGuess(answer: string, guess: string): WdMark[] {
  const a = answer.toLowerCase();
  const g = guess.toLowerCase();
  const n = a.length;
  const marks: WdMark[] = new Array(n).fill("absent");
  const rest = new Map<string, number>();
  for (let i = 0; i < n; i++) {
    if (g[i] === a[i]) marks[i] = "correct";
    else rest.set(a[i], (rest.get(a[i]) ?? 0) + 1);
  }
  for (let i = 0; i < n; i++) {
    if (marks[i] === "correct") continue;
    const left = rest.get(g[i]) ?? 0;
    if (left > 0) {
      marks[i] = "present";
      rest.set(g[i], left - 1);
    }
  }
  return marks;
}

/* キーボード表示用: 文字ごとの最良ステータス（correct > present > absent） */
export function mergeKeyState(
  state: ReadonlyMap<string, WdMark>,
  guess: string,
  marks: readonly WdMark[],
): Map<string, WdMark> {
  const rank: Record<WdMark, number> = { absent: 0, present: 1, correct: 2 };
  const next = new Map(state);
  for (let i = 0; i < guess.length; i++) {
    const ch = guess[i];
    const prev = next.get(ch);
    if (prev == null || rank[marks[i]] > rank[prev]) next.set(ch, marks[i]);
  }
  return next;
}

export function isWin(marks: readonly WdMark[]): boolean {
  return marks.every((m) => m === "correct");
}
