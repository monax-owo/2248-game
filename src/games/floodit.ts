// フラッドイット ロジック（UI 非依存の純粋モジュール）
// 左上と同色でつながった領域の色を変えると、隣接する同色セルを取り込んで
// 領域が広がる。制限手数内に盤面全体を1色にそろえればクリア。
// 色を変え続ければ最終的には必ず全面同色にできるため、ランダム盤面は
// 常に「解ける」。難易度は制限手数で担保する。
export interface FiDifficulty {
  id: string;
  label: string;
  size: number;
  colors: number;
  maxMoves: number;
}

export const FI_DIFFICULTIES: FiDifficulty[] = [
  { id: "easy", label: "かんたん 8×8・4色", size: 8, colors: 4, maxMoves: 20 },
  { id: "normal", label: "ふつう 10×10・5色", size: 10, colors: 5, maxMoves: 26 },
  { id: "hard", label: "むずかしい 12×12・6色", size: 12, colors: 6, maxMoves: 32 },
];

/* 色番号（0始まり）に対応する記号。色だけに頼らず区別できるようにする。 */
export const FI_SYMBOLS = ["●", "▲", "■", "◆", "★", "♥"];

/* 左上（index 0）と同色でつながった領域のセル番号集合 */
export function floodRegion(board: number[], size: number): Set<number> {
  const color = board[0];
  const region = new Set<number>([0]);
  const stack = [0];
  while (stack.length > 0) {
    const i = stack.pop()!;
    const x = i % size, y = Math.floor(i / size);
    const tryAdd = (j: number) => {
      if (!region.has(j) && board[j] === color) {
        region.add(j);
        stack.push(j);
      }
    };
    if (x > 0) tryAdd(i - 1);
    if (x < size - 1) tryAdd(i + 1);
    if (y > 0) tryAdd(i - size);
    if (y < size - 1) tryAdd(i + size);
  }
  return region;
}

/* 領域の色を color に変えた新しい盤面を返す。
   現在の領域色と同じ色を指定した場合はそのまま（コピー）を返す。 */
export function applyColor(board: number[], size: number, color: number): number[] {
  if (board[0] === color) return board.slice();
  const region = floodRegion(board, size);
  const next = board.slice();
  for (const i of region) next[i] = color;
  return next;
}

/* 盤面が全面同色かどうか */
export function isComplete(board: number[]): boolean {
  return board.every((c) => c === board[0]);
}

/* 領域に隣接している色の集合（現在の領域色を除く） */
export function adjacentColors(board: number[], size: number): Set<number> {
  const region = floodRegion(board, size);
  const out = new Set<number>();
  for (const i of region) {
    const x = i % size, y = Math.floor(i / size);
    const check = (j: number) => { if (!region.has(j)) out.add(board[j]); };
    if (x > 0) check(i - 1);
    if (x < size - 1) check(i + 1);
    if (y > 0) check(i - size);
    if (y < size - 1) check(i + size);
  }
  out.delete(board[0]);
  return out;
}

/* 貪欲ソルバ: 毎手、領域が最も大きくなる色を選ぶ。
   解手順（色の列）を返す。制限を超えたら null。
   テストでの解可能性・手数上限の検証に使う。 */
export function greedySolve(
  board: number[], size: number, colors: number, limit = 500,
): number[] | null {
  let cur = board.slice();
  const moves: number[] = [];
  while (!isComplete(cur)) {
    if (moves.length >= limit) return null;
    let bestColor = -1;
    let bestSize = -1;
    for (let c = 0; c < colors; c++) {
      if (c === cur[0]) continue;
      const sizeAfter = floodRegion(applyColor(cur, size, c), size).size;
      if (sizeAfter > bestSize) {
        bestSize = sizeAfter;
        bestColor = c;
      }
    }
    if (bestColor < 0) return null;
    cur = applyColor(cur, size, bestColor);
    moves.push(bestColor);
  }
  return moves;
}

/* ランダム盤面を生成する */
export function generate(size: number, colors: number, rng: () => number = Math.random): number[] {
  const board = new Array<number>(size * size);
  for (let i = 0; i < board.length; i++) {
    board[i] = Math.floor(rng() * colors);
  }
  return board;
}
