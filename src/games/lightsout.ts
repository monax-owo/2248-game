// ライツアウト ロジック（UI 非依存の純粋モジュール）
// セルを押すと自身と上下左右が反転する。全消灯でクリア。
// 生成は「全消灯からランダムに押す」方式なので必ず解ける
// （生成に使った押し手順をもう一度たどれば消灯する）。
export interface LoDifficulty {
  id: string;
  label: string;
  size: number;
  presses: number;
}

export const LO_DIFFICULTIES: LoDifficulty[] = [
  { id: "easy", label: "かんたん 3×3", size: 3, presses: 3 },
  { id: "normal", label: "ふつう 4×4", size: 4, presses: 6 },
  { id: "hard", label: "むずかしい 5×5", size: 5, presses: 10 },
];

/* idx のセルと上下左右を反転した新しい状態を返す */
export function toggleCell(state: boolean[], size: number, idx: number): boolean[] {
  const next = state.slice();
  const x = idx % size, y = Math.floor(idx / size);
  const flip = (i: number) => { next[i] = !next[i]; };
  flip(idx);
  if (x > 0) flip(idx - 1);
  if (x < size - 1) flip(idx + 1);
  if (y > 0) flip(idx - size);
  if (y < size - 1) flip(idx + size);
  return next;
}

/* 押し手順（セル番号の列）を適用する */
export function applyPresses(state: boolean[], size: number, presses: number[]): boolean[] {
  let cur = state;
  for (const p of presses) cur = toggleCell(cur, size, p);
  return cur;
}

export function isSolved(state: boolean[]): boolean {
  return state.every((v) => !v);
}

export function litCount(state: boolean[]): number {
  return state.filter(Boolean).length;
}

export interface LoPuzzle {
  state: boolean[];
  presses: number[]; // 生成に使った押し手順（この通りに押せば解ける）
}

/* 全消灯から presses 回ランダムに押して初期盤面を作る。
   偶然すべて消えたまま（または点灯が少なすぎる）場合は引き直す。 */
export function generate(size: number, presses: number, rng: () => number = Math.random): LoPuzzle {
  const total = size * size;
  for (let attempt = 0; attempt < 100; attempt++) {
    const chosen = new Set<number>();
    while (chosen.size < Math.min(presses, total)) {
      chosen.add(Math.floor(rng() * total));
    }
    const pressList = [...chosen];
    const state = applyPresses(new Array<boolean>(total).fill(false), size, pressList);
    if (!isSolved(state) && litCount(state) >= 2) {
      return { state, presses: pressList };
    }
  }
  // フォールバック（到達しない想定）: 隅を押した盤面
  const pressList = [0];
  return {
    state: applyPresses(new Array<boolean>(total).fill(false), size, pressList),
    presses: pressList,
  };
}
