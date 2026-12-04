// マインスイーパ ロジック（UI 非依存の純粋モジュール）
// 盤面は1次元配列（行優先）。地雷配置は初手安全のため、最初のクリック後に
// そのセルと周囲を避けて生成する。
export interface MsDifficulty {
  id: string;
  label: string;
  cols: number;
  rows: number;
  mines: number;
}

export const MS_DIFFICULTIES: MsDifficulty[] = [
  { id: "easy", label: "かんたん 9×9", cols: 9, rows: 9, mines: 10 },
  { id: "normal", label: "ふつう 16×16", cols: 16, rows: 16, mines: 40 },
  { id: "hard", label: "むずかしい 30×16", cols: 30, rows: 16, mines: 99 },
];

export function neighborIndices(cols: number, rows: number, idx: number): number[] {
  const x = idx % cols, y = Math.floor(idx / cols);
  const out: number[] = [];
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      out.push(ny * cols + nx);
    }
  }
  return out;
}

/* 地雷を配置する。safeIdx とその周囲（可能な範囲で）には置かない */
export function generateMines(
  cols: number, rows: number, mineCount: number, safeIdx: number,
  rng: () => number = Math.random
): boolean[] {
  const total = cols * rows;
  const mines = new Array<boolean>(total).fill(false);
  let excluded = new Set<number>([safeIdx, ...neighborIndices(cols, rows, safeIdx)]);
  if (total - excluded.size < mineCount) excluded = new Set<number>([safeIdx]);
  const candidates: number[] = [];
  for (let i = 0; i < total; i++) if (!excluded.has(i)) candidates.push(i);
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }
  for (let k = 0; k < mineCount; k++) mines[candidates[k]] = true;
  return mines;
}

/* 各セルの周囲地雷数（地雷セルは -1） */
export function computeNumbers(cols: number, rows: number, mines: boolean[]): number[] {
  const total = cols * rows;
  const nums = new Array<number>(total).fill(0);
  for (let i = 0; i < total; i++) {
    if (mines[i]) { nums[i] = -1; continue; }
    nums[i] = neighborIndices(cols, rows, i).filter((n) => mines[n]).length;
  }
  return nums;
}

/* セルを開く。0 のセルはつながる範囲を一括で開く（フラッドフィル）。
   新しい revealed 配列を返す。地雷を開いた場合はそのセルだけが開く。 */
export function revealCells(
  cols: number, rows: number, mines: boolean[], numbers: number[],
  revealed: boolean[], flagged: boolean[], idx: number
): boolean[] {
  const next = revealed.slice();
  if (next[idx] || flagged[idx]) return next;
  if (mines[idx]) { next[idx] = true; return next; }
  const stack = [idx];
  while (stack.length) {
    const cur = stack.pop()!;
    if (next[cur] || flagged[cur] || mines[cur]) continue;
    next[cur] = true;
    if (numbers[cur] === 0) {
      for (const n of neighborIndices(cols, rows, cur)) {
        if (!next[n]) stack.push(n);
      }
    }
  }
  return next;
}

/* 勝利判定: 地雷以外の全セルが開いているか */
export function isWin(mines: boolean[], revealed: boolean[]): boolean {
  for (let i = 0; i < mines.length; i++) {
    if (!mines[i] && !revealed[i]) return false;
  }
  return true;
}
