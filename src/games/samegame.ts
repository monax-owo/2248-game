// セイムゲーム ロジック（UI 非依存の純粋モジュール）
// 同色で隣接した2個以上の塊をクリックすると消え、上から落ちて左に詰まる。
// 全部消せばクリア。消せる塊がなくなったら終了。
// 盤面は行優先（index = y * width + x、y=0 が上）。空セルは null。
export interface SgDifficulty {
  id: string;
  label: string;
  width: number;
  height: number;
  colors: number;
}

export const SG_DIFFICULTIES: SgDifficulty[] = [
  { id: "easy", label: "かんたん 10×8・3色", width: 10, height: 8, colors: 3 },
  { id: "normal", label: "ふつう 12×9・4色", width: 12, height: 9, colors: 4 },
  { id: "hard", label: "むずかしい 15×10・5色", width: 15, height: 10, colors: 5 },
];

/* 全消しボーナス */
export const CLEAR_BONUS = 1000;

export type SgCell = number | null;

/* idx と同色でつながった塊のセル番号集合（空セルなら空集合） */
export function groupAt(board: SgCell[], width: number, height: number, idx: number): Set<number> {
  const color = board[idx];
  const group = new Set<number>();
  if (color == null) return group;
  group.add(idx);
  const stack = [idx];
  while (stack.length > 0) {
    const i = stack.pop()!;
    const x = i % width, y = Math.floor(i / width);
    const tryAdd = (j: number) => {
      if (!group.has(j) && board[j] === color) {
        group.add(j);
        stack.push(j);
      }
    };
    if (x > 0) tryAdd(i - 1);
    if (x < width - 1) tryAdd(i + 1);
    if (y > 0) tryAdd(i - width);
    if (y < height - 1) tryAdd(i + width);
  }
  return group;
}

/* n 個消去の得点（n*(n-1) 方式） */
export function pointsFor(count: number): number {
  return count >= 2 ? count * (count - 1) : 0;
}

export interface SgRemoval {
  board: SgCell[];
  removed: number;
  points: number;
}

/* 落下＋左詰めを適用した盤面を返す */
export function collapse(board: SgCell[], width: number, height: number): SgCell[] {
  // 列ごとに下詰め
  const cols: SgCell[][] = [];
  for (let x = 0; x < width; x++) {
    const col: SgCell[] = [];
    for (let y = height - 1; y >= 0; y--) {
      const v = board[y * width + x];
      if (v != null) col.push(v);
    }
    while (col.length < height) col.push(null);
    col.reverse(); // 上から下の順に戻す（先頭が最上段）
    cols.push(col);
  }
  // 空でない列を左へ詰める
  const filled = cols.filter((col) => col.some((v) => v != null));
  while (filled.length < width) filled.push(new Array<SgCell>(height).fill(null));
  const out = new Array<SgCell>(width * height).fill(null);
  for (let x = 0; x < width; x++) {
    for (let y = 0; y < height; y++) {
      out[y * width + x] = filled[x][y];
    }
  }
  return out;
}

/* idx の塊を消去する。2個未満なら何もしない（removed: 0）。 */
export function removeGroup(board: SgCell[], width: number, height: number, idx: number): SgRemoval {
  const group = groupAt(board, width, height, idx);
  if (group.size < 2) return { board: board.slice(), removed: 0, points: 0 };
  const next = board.slice();
  for (const i of group) next[i] = null;
  return {
    board: collapse(next, width, height),
    removed: group.size,
    points: pointsFor(group.size),
  };
}

/* 消せる塊（同色の隣接ペア）が残っているか */
export function hasMoves(board: SgCell[], width: number, height: number): boolean {
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const v = board[y * width + x];
      if (v == null) continue;
      if (x < width - 1 && board[y * width + x + 1] === v) return true;
      if (y < height - 1 && board[(y + 1) * width + x] === v) return true;
    }
  }
  return false;
}

export function remainingCount(board: SgCell[]): number {
  return board.filter((v) => v != null).length;
}

export function isCleared(board: SgCell[]): boolean {
  return remainingCount(board) === 0;
}

/* ランダム盤面。消せる塊が必ずある盤面だけを返す。 */
export function generate(
  width: number, height: number, colors: number, rng: () => number = Math.random,
): SgCell[] {
  for (let attempt = 0; attempt < 100; attempt++) {
    const board = new Array<SgCell>(width * height);
    for (let i = 0; i < board.length; i++) {
      board[i] = Math.floor(rng() * colors);
    }
    if (hasMoves(board, width, height)) return board;
  }
  // フォールバック（到達しない想定）: 先頭2セルを同色にする
  const board = new Array<SgCell>(width * height).fill(0);
  return board;
}
