// リバーシ ロジック（UI 非依存の純粋モジュール）
// 8×8。セル: 0=空, 1=黒（プレイヤー）, 2=白（CPU）。
// 相手の石を挟む手だけが合法手で、挟んだ石はすべて反転する。
// 両者とも合法手が無ければ終局。
export const EMPTY = 0;
export const BLACK = 1;
export const WHITE = 2;

export type Disc = 0 | 1 | 2;

export interface RvDifficulty {
  id: string;
  label: string;
  /** 0: ランダム寄り / 1: 貪欲 / 2: 探索読み */
  level: 0 | 1 | 2;
}

export const RV_DIFFICULTIES: RvDifficulty[] = [
  { id: "easy", label: "よわい（ランダム）", level: 0 },
  { id: "normal", label: "ふつう（貪欲）", level: 1 },
  { id: "hard", label: "つよい（読み）", level: 2 },
];

const DIRS: ReadonlyArray<readonly [number, number]> = [
  [-1, -1], [0, -1], [1, -1],
  [-1, 0], [1, 0],
  [-1, 1], [0, 1], [1, 1],
];

export function opponent(p: Disc): Disc {
  return (p === BLACK ? WHITE : BLACK) as Disc;
}

export function initialBoard(): Disc[] {
  const b = new Array<Disc>(64).fill(EMPTY);
  b[27] = WHITE; b[28] = BLACK;
  b[35] = BLACK; b[36] = WHITE;
  return b;
}

/* idx に p が置いたとき反転する石の列（置けない場合は空配列） */
export function flipsFor(board: Disc[], idx: number, p: Disc): number[] {
  if (board[idx] !== EMPTY) return [];
  const x = idx % 8, y = Math.floor(idx / 8);
  const opp = opponent(p);
  const flips: number[] = [];
  for (const [dx, dy] of DIRS) {
    const line: number[] = [];
    let cx = x + dx, cy = y + dy;
    while (cx >= 0 && cx < 8 && cy >= 0 && cy < 8 && board[cy * 8 + cx] === opp) {
      line.push(cy * 8 + cx);
      cx += dx; cy += dy;
    }
    if (line.length > 0 && cx >= 0 && cx < 8 && cy >= 0 && cy < 8 && board[cy * 8 + cx] === p) {
      flips.push(...line);
    }
  }
  return flips;
}

export interface Move {
  idx: number;
  flips: number[];
}

export function legalMoves(board: Disc[], p: Disc): Move[] {
  const moves: Move[] = [];
  for (let i = 0; i < 64; i++) {
    if (board[i] !== EMPTY) continue;
    const flips = flipsFor(board, i, p);
    if (flips.length > 0) moves.push({ idx: i, flips });
  }
  return moves;
}

export function applyMove(board: Disc[], move: Move, p: Disc): Disc[] {
  const next = board.slice() as Disc[];
  next[move.idx] = p;
  for (const f of move.flips) next[f] = p;
  return next;
}

export function countDiscs(board: Disc[]): { black: number; white: number } {
  let black = 0, white = 0;
  for (const c of board) {
    if (c === BLACK) black++;
    else if (c === WHITE) white++;
  }
  return { black, white };
}

export function isGameOver(board: Disc[]): boolean {
  return legalMoves(board, BLACK).length === 0 && legalMoves(board, WHITE).length === 0;
}

/* 位置評価（白黒共通の重み表。隅が最重要、隅の隣は危険） */
const WEIGHTS: number[] = [
  120, -20, 20, 5, 5, 20, -20, 120,
  -20, -40, -5, -5, -5, -5, -40, -20,
  20, -5, 15, 3, 3, 15, -5, 20,
  5, -5, 3, 3, 3, 3, -5, 5,
  5, -5, 3, 3, 3, 3, -5, 5,
  20, -5, 15, 3, 3, 15, -5, 20,
  -20, -40, -5, -5, -5, -5, -40, -20,
  120, -20, 20, 5, 5, 20, -20, 120,
];

function evaluate(board: Disc[], p: Disc): number {
  const opp = opponent(p);
  let score = 0;
  for (let i = 0; i < 64; i++) {
    if (board[i] === p) score += WEIGHTS[i];
    else if (board[i] === opp) score -= WEIGHTS[i];
  }
  // 着手可能手数の差（中盤の機動力）
  score += 4 * (legalMoves(board, p).length - legalMoves(board, opp).length);
  return score;
}

function minimax(board: Disc[], turn: Disc, root: Disc, depth: number, alpha: number, beta: number): number {
  if (depth === 0 || isGameOver(board)) {
    if (isGameOver(board)) {
      const { black, white } = countDiscs(board);
      const diff = root === BLACK ? black - white : white - black;
      return diff * 10 + evaluate(board, root) * 0.01;
    }
    return evaluate(board, root);
  }
  const moves = legalMoves(board, turn);
  if (moves.length === 0) {
    return minimax(board, opponent(turn), root, depth - 1, alpha, beta); // パス
  }
  const maximizing = turn === root;
  let best = maximizing ? -Infinity : Infinity;
  for (const m of moves) {
    const v = minimax(applyMove(board, m, turn), opponent(turn), root, depth - 1, alpha, beta);
    if (maximizing) { best = Math.max(best, v); alpha = Math.max(alpha, best); }
    else { best = Math.min(best, v); beta = Math.min(beta, best); }
    if (beta <= alpha) break;
  }
  return best;
}

/* CPU の手選択。level: 0=ランダム寄り（たまに最善）, 1=反転数最大＋隅優先, 2=探索読み */
export function chooseCpuMove(board: Disc[], p: Disc, level: 0 | 1 | 2, rng: () => number = Math.random): Move | null {
  const moves = legalMoves(board, p);
  if (moves.length === 0) return null;
  if (level === 0) {
    // 30% で貪欲、それ以外はランダム（よわい）
    if (rng() < 0.3) return greedyMove(moves);
    return moves[Math.floor(rng() * moves.length)];
  }
  if (level === 1) return greedyMove(moves);
  let best = -Infinity;
  let bestMoves: Move[] = [];
  for (const m of moves) {
    const v = minimax(applyMove(board, m, p), opponent(p), p, 4, -Infinity, Infinity);
    if (v > best + 1e-9) { best = v; bestMoves = [m]; }
    else if (Math.abs(v - best) <= 1e-9) bestMoves.push(m);
  }
  return bestMoves[Math.floor(rng() * bestMoves.length)];
}

function greedyMove(moves: Move[]): Move {
  let best = moves[0];
  for (const m of moves) {
    const cornerBonus = (m: Move) => (m.idx === 0 || m.idx === 7 || m.idx === 56 || m.idx === 63 ? 100 : 0);
    if (m.flips.length + cornerBonus(m) > best.flips.length + cornerBonus(best)) best = m;
  }
  return best;
}
