// 数独 ロジック（UI 非依存の純粋モジュール）
// 盤面は number[81]（0=空き）。生成は「完成盤面からセルを抜き、
// 解が一意でなくなる抜き方は戻す」方式で一意解を保証する。
// ソルバは行・列・ブロックの使用数字をビットマスクで管理する高速版。
export type Grid = number[];

export const SUDOKU_DIFFICULTIES = [
  { id: "easy", label: "かんたん", holes: 30 },
  { id: "normal", label: "ふつう", holes: 40 },
  { id: "hard", label: "むずかしい", holes: 50 },
] as const;

export function emptyGrid(): Grid {
  return new Array<number>(81).fill(0);
}

function rowOf(i: number): number { return Math.floor(i / 9); }
function colOf(i: number): number { return i % 9; }
function boxOf(i: number): number {
  return Math.floor(rowOf(i) / 3) * 3 + Math.floor(colOf(i) / 3);
}

/* idx に n を置けるか（行・列・ブロックの重複チェック） */
export function canPlace(grid: Grid, idx: number, n: number): boolean {
  const r = rowOf(idx), c = colOf(idx), b = boxOf(idx);
  for (let i = 0; i < 81; i++) {
    if (i === idx) continue;
    if (grid[i] !== n) continue;
    if (rowOf(i) === r || colOf(i) === c || boxOf(i) === b) return false;
  }
  return true;
}

/* ---------- ビットマスクソルバ ---------- */
const FULL_MASK = 0x3fe; // bit 1..9

interface Masks { row: number[]; col: number[]; box: number[]; }

function masksFrom(grid: Grid): Masks | null {
  const masks: Masks = {
    row: new Array<number>(9).fill(0),
    col: new Array<number>(9).fill(0),
    box: new Array<number>(9).fill(0),
  };
  for (let i = 0; i < 81; i++) {
    const v = grid[i];
    if (v === 0) continue;
    const bit = 1 << v;
    const r = rowOf(i), c = colOf(i), b = boxOf(i);
    if ((masks.row[r] & bit) || (masks.col[c] & bit) || (masks.box[b] & bit)) {
      return null; // 与えられた数字同士が矛盾
    }
    masks.row[r] |= bit;
    masks.col[c] |= bit;
    masks.box[b] |= bit;
  }
  return masks;
}

function popcount(x: number): number {
  let c = 0;
  while (x) { x &= x - 1; c++; }
  return c;
}

/* 候補が最も少ない空きセルと、その候補マスクを返す（空きなしは idx=-1） */
function pickCell(grid: Grid, masks: Masks): { idx: number; avail: number } {
  let bestIdx = -1;
  let bestAvail = 0;
  let bestCount = 10;
  for (let i = 0; i < 81; i++) {
    if (grid[i] !== 0) continue;
    const avail = FULL_MASK & ~(masks.row[rowOf(i)] | masks.col[colOf(i)] | masks.box[boxOf(i)]);
    const cnt = popcount(avail);
    if (cnt < bestCount) {
      bestCount = cnt;
      bestIdx = i;
      bestAvail = avail;
      if (cnt <= 1) break;
    }
  }
  return { idx: bestIdx, avail: bestAvail };
}

function shuffle<T>(arr: T[], rng: () => number): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function digitsOf(mask: number): number[] {
  const out: number[] = [];
  for (let n = 1; n <= 9; n++) if (mask & (1 << n)) out.push(n);
  return out;
}

/* 解を1つ求める（解けなければ null）。元の盤面は変更しない */
export function solve(grid: Grid, rng: () => number = Math.random): Grid | null {
  const masks = masksFrom(grid);
  if (!masks) return null;
  const g = grid.slice();
  const bt = (): boolean => {
    const { idx, avail } = pickCell(g, masks);
    if (idx === -1) return true;
    if (avail === 0) return false;
    const r = rowOf(idx), c = colOf(idx), b = boxOf(idx);
    for (const n of shuffle(digitsOf(avail), rng)) {
      const bit = 1 << n;
      g[idx] = n;
      masks.row[r] |= bit; masks.col[c] |= bit; masks.box[b] |= bit;
      if (bt()) return true;
      g[idx] = 0;
      masks.row[r] &= ~bit; masks.col[c] &= ~bit; masks.box[b] &= ~bit;
    }
    return false;
  };
  return bt() ? g : null;
}

/* 解の数を数える（limit に達したら打ち切る） */
export function countSolutions(grid: Grid, limit = 2): number {
  const masks = masksFrom(grid);
  if (!masks) return 0;
  const g = grid.slice();
  let count = 0;
  const bt = (): void => {
    if (count >= limit) return;
    const { idx, avail } = pickCell(g, masks);
    if (idx === -1) { count++; return; }
    if (avail === 0) return;
    const r = rowOf(idx), c = colOf(idx), b = boxOf(idx);
    for (const n of digitsOf(avail)) {
      const bit = 1 << n;
      g[idx] = n;
      masks.row[r] |= bit; masks.col[c] |= bit; masks.box[b] |= bit;
      bt();
      g[idx] = 0;
      masks.row[r] &= ~bit; masks.col[c] &= ~bit; masks.box[b] &= ~bit;
      if (count >= limit) return;
    }
  };
  bt();
  return count;
}

/* ランダムな完成盤面を生成する */
export function generateSolution(rng: () => number = Math.random): Grid {
  const solved = solve(emptyGrid(), rng);
  return solved ?? emptyGrid();
}

export interface SudokuPuzzle {
  puzzle: Grid;    // 問題（0=空き）
  solution: Grid;  // 一意解
  givens: boolean[];
}

/* 一意解を保ちながら holes 個のセルを抜く */
export function generatePuzzle(holes: number, rng: () => number = Math.random): SudokuPuzzle {
  const solution = generateSolution(rng);
  const puzzle = solution.slice();
  let removed = 0;
  let order = shuffle([...Array(81).keys()], rng);
  // 1パスで目標に届かない場合は順序を変えてもう1パス試す
  for (let pass = 0; pass < 2 && removed < holes; pass++) {
    for (const idx of order) {
      if (removed >= holes) break;
      if (puzzle[idx] === 0) continue;
      const backup = puzzle[idx];
      puzzle[idx] = 0;
      if (countSolutions(puzzle, 2) !== 1) {
        puzzle[idx] = backup; // 一意でなくなる抜き方は戻す
      } else {
        removed++;
      }
    }
    order = shuffle([...Array(81).keys()], rng);
  }
  return {
    puzzle,
    solution,
    givens: puzzle.map((v) => v !== 0),
  };
}

/* 重複しているセルの集合（同値が同じ行・列・ブロックにあるセル） */
export function findConflicts(grid: Grid): Set<number> {
  const bad = new Set<number>();
  for (let i = 0; i < 81; i++) {
    if (grid[i] === 0) continue;
    for (let j = i + 1; j < 81; j++) {
      if (grid[j] !== grid[i]) continue;
      if (rowOf(i) === rowOf(j) || colOf(i) === colOf(j) || boxOf(i) === boxOf(j)) {
        bad.add(i);
        bad.add(j);
      }
    }
  }
  return bad;
}

/* 完成判定: 空きがなく重複もない */
export function isComplete(grid: Grid): boolean {
  return grid.every((v) => v !== 0) && findConflicts(grid).size === 0;
}
