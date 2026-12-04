// 15パズル（スライディングパズル）ロジック（UI 非依存の純粋モジュール）
// 盤面は number[size*size]、0 が空き。生成は完成状態からランダムに
// スライドを繰り返す方式なので必ず解ける。
export interface FifteenDifficulty {
  id: string;
  label: string;
  size: number;
  scrambles: number;
}

export const FIFTEEN_DIFFICULTIES: FifteenDifficulty[] = [
  { id: "easy", label: "かんたん 3×3", size: 3, scrambles: 40 },
  { id: "normal", label: "ふつう 4×4", size: 4, scrambles: 100 },
  { id: "hard", label: "むずかしい 5×5", size: 5, scrambles: 180 },
];

export function solvedState(size: number): number[] {
  const total = size * size;
  return Array.from({ length: total }, (_, i) => (i + 1) % total);
}

export function isSolved(state: number[]): boolean {
  return state.every((v, i) => v === (i + 1) % state.length);
}

export function blankIndex(state: number[]): number {
  return state.indexOf(0);
}

/* 空きに隣接する（スライドできる）タイルのインデックス */
export function slidableIndices(state: number[], size: number): number[] {
  const b = blankIndex(state);
  const bx = b % size, by = Math.floor(b / size);
  const out: number[] = [];
  if (bx > 0) out.push(b - 1);
  if (bx < size - 1) out.push(b + 1);
  if (by > 0) out.push(b - size);
  if (by < size - 1) out.push(b + size);
  return out;
}

/* idx のタイルをスライドさせる。空きと同じ行・列にあれば間のタイルも
   まとめてずらす。動かせなければ null。 */
export function moveTile(state: number[], size: number, idx: number): number[] | null {
  const b = blankIndex(state);
  if (idx === b) return null;
  const bx = b % size, by = Math.floor(b / size);
  const x = idx % size, y = Math.floor(idx / size);
  if (x !== bx && y !== by) return null;
  const next = state.slice();
  if (y === by) {
    const step = x > bx ? 1 : -1;
    for (let cx = bx; cx !== x; cx += step) next[by * size + cx] = next[by * size + cx + step];
    next[idx] = 0;
  } else {
    const step = y > by ? 1 : -1;
    for (let cy = by; cy !== y; cy += step) next[cy * size + bx] = next[(cy + step) * size + bx];
    next[idx] = 0;
  }
  return next;
}

/* 完成状態からランダムスライドを繰り返して初期盤面を作る
   （直前の手の逆行は避け、完成状態に戻っていたら引き直す） */
export function generate(size: number, scrambles: number, rng: () => number = Math.random): number[] {
  for (let attempt = 0; attempt < 50; attempt++) {
    let state = solvedState(size);
    let prevBlank = -1;
    for (let m = 0; m < scrambles; m++) {
      const options = slidableIndices(state, size).filter((i) => i !== prevBlank);
      const pick = options[Math.floor(rng() * options.length)];
      prevBlank = blankIndex(state);
      state = moveTile(state, size, pick)!;
    }
    if (!isSolved(state)) return state;
  }
  // フォールバック: 先頭2枚を入れ替えた手作業盤面（解けない配置を避けるため
  // 実際は到達しない想定だが、最後の手段として1手だけ動かす）
  return moveTile(solvedState(size), size, size * size - 2)!;
}

/* 解可能性の不変条件（偶奇性）: 生成方式の検証用
   逆転数 + （空きの行位置の下から数えた距離）の偶奇が完成時と一致すれば解ける */
export function isSolvable(state: number[], size: number): boolean {
  const tiles = state.filter((v) => v !== 0);
  let inversions = 0;
  for (let i = 0; i < tiles.length; i++) {
    for (let j = i + 1; j < tiles.length; j++) {
      if (tiles[i] > tiles[j]) inversions++;
    }
  }
  if (size % 2 === 1) return inversions % 2 === 0;
  const blankRowFromBottom = size - Math.floor(blankIndex(state) / size);
  return (inversions + blankRowFromBottom) % 2 === 1;
}
