// 四目並べ ロジック（UI 非依存の純粋モジュール）
// 7列×6行。idx = row*7 + col、row 0 が最下段（落下の都合）。
// セル: 0=空, 1=プレイヤー, 2=CPU。縦・横・斜めのどれか4つ並べれば勝ち。
export const C4_EMPTY = 0;
export const C4_PLAYER = 1;
export const C4_CPU = 2;
export const C4_COLS = 7;
export const C4_ROWS = 6;

export type C4Cell = 0 | 1 | 2;

export interface C4Difficulty {
  id: string;
  label: string;
  depth: number;
  /** true なら時々ランダムに指す（よわい） */
  blunder: boolean;
}

export const C4_DIFFICULTIES: C4Difficulty[] = [
  { id: "easy", label: "よわい（読み1）", depth: 1, blunder: true },
  { id: "normal", label: "ふつう（読み4）", depth: 4, blunder: false },
  { id: "hard", label: "つよい（読み7）", depth: 7, blunder: false },
];

export function emptyBoard(): C4Cell[] {
  return new Array<C4Cell>(C4_COLS * C4_ROWS).fill(C4_EMPTY);
}

export function c4Opponent(p: C4Cell): C4Cell {
  return (p === C4_PLAYER ? C4_CPU : C4_PLAYER) as C4Cell;
}

/* 列に落としたとき着地する行（満杯なら -1） */
export function landingRow(board: C4Cell[], col: number): number {
  for (let row = 0; row < C4_ROWS; row++) {
    if (board[row * C4_COLS + col] === C4_EMPTY) return row;
  }
  return -1;
}

export function dropPiece(board: C4Cell[], col: number, p: C4Cell): { board: C4Cell[]; row: number } | null {
  const row = landingRow(board, col);
  if (row < 0) return null;
  const next = board.slice() as C4Cell[];
  next[row * C4_COLS + col] = p;
  return { board: next, row };
}

export function openColumns(board: C4Cell[]): number[] {
  const cols: number[] = [];
  for (let c = 0; c < C4_COLS; c++) if (landingRow(board, c) >= 0) cols.push(c);
  return cols;
}

const WIN_DIRS: ReadonlyArray<readonly [number, number]> = [
  [1, 0], [0, 1], [1, 1], [1, -1],
];

/* 勝者がいれば { player, line } を返す */
export function findWinner(board: C4Cell[]): { player: C4Cell; line: number[] } | null {
  for (let row = 0; row < C4_ROWS; row++) {
    for (let col = 0; col < C4_COLS; col++) {
      const p = board[row * C4_COLS + col];
      if (p === C4_EMPTY) continue;
      for (const [dc, dr] of WIN_DIRS) {
        const line = [row * C4_COLS + col];
        let ok = true;
        for (let k = 1; k < 4; k++) {
          const c2 = col + dc * k, r2 = row + dr * k;
          if (c2 < 0 || c2 >= C4_COLS || r2 < 0 || r2 >= C4_ROWS || board[r2 * C4_COLS + c2] !== p) {
            ok = false; break;
          }
          line.push(r2 * C4_COLS + c2);
        }
        if (ok) return { player: p, line };
      }
    }
  }
  return null;
}

export function isFull(board: C4Cell[]): boolean {
  return board.every((c) => c !== C4_EMPTY);
}

/* 4マス窓の評価（root 視点） */
function scoreWindow(cells: C4Cell[], root: C4Cell): number {
  const opp = c4Opponent(root);
  let mine = 0, theirs = 0, empty = 0;
  for (const c of cells) {
    if (c === root) mine++;
    else if (c === opp) theirs++;
    else empty++;
  }
  if (mine === 4) return 100000;
  if (theirs === 4) return -100000;
  if (mine === 3 && empty === 1) return 120;
  if (theirs === 3 && empty === 1) return -140;
  if (mine === 2 && empty === 2) return 12;
  if (theirs === 2 && empty === 2) return -10;
  return 0;
}

function evaluate(board: C4Cell[], root: C4Cell): number {
  let score = 0;
  // 中央列の占有ボーナス
  for (let row = 0; row < C4_ROWS; row++) {
    const c = board[row * C4_COLS + 3];
    if (c === root) score += 6;
    else if (c === c4Opponent(root)) score -= 6;
  }
  for (let row = 0; row < C4_ROWS; row++) {
    for (let col = 0; col < C4_COLS; col++) {
      for (const [dc, dr] of WIN_DIRS) {
        const cells: C4Cell[] = [];
        let ok = true;
        for (let k = 0; k < 4; k++) {
          const c2 = col + dc * k, r2 = row + dr * k;
          if (c2 < 0 || c2 >= C4_COLS || r2 < 0 || r2 >= C4_ROWS) { ok = false; break; }
          cells.push(board[r2 * C4_COLS + c2]);
        }
        if (ok) score += scoreWindow(cells, root);
      }
    }
  }
  return score;
}

/* turn 視点の negamax（符号反転で両者共通化） */
function search(board: C4Cell[], turn: C4Cell, depth: number, alpha: number, beta: number): number {
  const win = findWinner(board);
  if (win) return win.player === turn ? 1000000 + depth : -1000000 - depth;
  if (isFull(board)) return 0;
  if (depth === 0) return evaluate(board, turn);
  let best = -Infinity;
  // 中央に近い列から探索すると枝刈りが効く
  const cols = openColumns(board).sort((a, b) => Math.abs(a - 3) - Math.abs(b - 3));
  for (const col of cols) {
    const dropped = dropPiece(board, col, turn)!;
    const v = -search(dropped.board, c4Opponent(turn), depth - 1, -beta, -alpha);
    if (v > best) best = v;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  return best;
}

/* CPU の列選択。見つからなければ null */
export function chooseCpuColumn(
  board: C4Cell[],
  p: C4Cell,
  diff: C4Difficulty,
  rng: () => number = Math.random,
): number | null {
  const cols = openColumns(board);
  if (cols.length === 0) return null;
  if (diff.blunder && rng() < 0.35) {
    return cols[Math.floor(rng() * cols.length)];
  }
  let best = -Infinity;
  let bestCols: number[] = [];
  const ordered = cols.slice().sort((a, b) => Math.abs(a - 3) - Math.abs(b - 3));
  for (const col of ordered) {
    const dropped = dropPiece(board, col, p)!;
    const v = -search(dropped.board, c4Opponent(p), diff.depth - 1, -Infinity, Infinity);
    if (v > best + 1e-9) { best = v; bestCols = [col]; }
    else if (Math.abs(v - best) <= 1e-9) bestCols.push(col);
  }
  return bestCols[Math.floor(rng() * bestCols.length)];
}
