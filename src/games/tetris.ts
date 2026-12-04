// テトリス ロジック（UI 非依存の純粋モジュール）
// 盤面は 10×20、セルは 0=空き / 1..7=ピース種。ピースは行列で表し、
// 回転は行列回転で処理する（壁キックなしのシンプル方式）。
export const COLS = 10;
export const ROWS = 20;

export type PieceType = 1 | 2 | 3 | 4 | 5 | 6 | 7;
export const PIECE_TYPES: PieceType[] = [1, 2, 3, 4, 5, 6, 7];

/* ピース形状（1=そのピースのセル）。インデックスがそのままセル値 */
export const SHAPES: Record<PieceType, number[][]> = {
  1: [ // I
    [0, 0, 0, 0],
    [1, 1, 1, 1],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ],
  2: [ // O
    [2, 2],
    [2, 2],
  ],
  3: [ // T
    [0, 3, 0],
    [3, 3, 3],
    [0, 0, 0],
  ],
  4: [ // S
    [0, 4, 4],
    [4, 4, 0],
    [0, 0, 0],
  ],
  5: [ // Z
    [5, 5, 0],
    [0, 5, 5],
    [0, 0, 0],
  ],
  6: [ // J
    [6, 0, 0],
    [6, 6, 6],
    [0, 0, 0],
  ],
  7: [ // L
    [0, 0, 7],
    [7, 7, 7],
    [0, 0, 0],
  ],
};

export type Board = number[][];

export function createBoard(): Board {
  return Array.from({ length: ROWS }, () => new Array<number>(COLS).fill(0));
}

/* 行列を時計回り (dir=1) / 反時計回り (dir=-1) に回転 */
export function rotateMatrix(m: number[][], dir: 1 | -1): number[][] {
  const n = m.length;
  const out: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (dir === 1) out[x][n - 1 - y] = m[y][x];
      else out[n - 1 - x][y] = m[y][x];
    }
  }
  return out;
}

/* shape を (px, py) に置けるか（盤外・既存ブロックとの衝突チェック） */
export function isValidPosition(board: Board, shape: number[][], px: number, py: number): boolean {
  for (let y = 0; y < shape.length; y++) {
    for (let x = 0; x < shape[y].length; x++) {
      if (!shape[y][x]) continue;
      const bx = px + x, by = py + y;
      if (bx < 0 || bx >= COLS || by >= ROWS) return false;
      if (by >= 0 && board[by][bx]) return false;
    }
  }
  return true;
}

/* shape を盤面に固定した新しい盤面を返す（元の盤面は変更しない） */
export function placePiece(board: Board, shape: number[][], px: number, py: number): Board {
  const next = board.map((row) => row.slice());
  for (let y = 0; y < shape.length; y++) {
    for (let x = 0; x < shape[y].length; x++) {
      if (!shape[y][x]) continue;
      const bx = px + x, by = py + y;
      if (by >= 0 && by < ROWS && bx >= 0 && bx < COLS) next[by][bx] = shape[y][x];
    }
  }
  return next;
}

/* そろった行を消し、新しい盤面と消去行数を返す */
export function clearLines(board: Board): { board: Board; lines: number } {
  const kept = board.filter((row) => row.some((v) => v === 0));
  const lines = ROWS - kept.length;
  const fresh = Array.from({ length: lines }, () => new Array<number>(COLS).fill(0));
  return { board: [...fresh, ...kept.map((row) => row.slice())], lines };
}

/* ハードドロップで落下する先の y */
export function dropY(board: Board, shape: number[][], px: number, py: number): number {
  let y = py;
  while (isValidPosition(board, shape, px, y + 1)) y++;
  return y;
}

/* 7種1巡（バッグ）ランダム */
export function createBag(rng: () => number = Math.random): PieceType[] {
  const bag = PIECE_TYPES.slice();
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
  return bag;
}

/* ライン消去スコア（ガイドライン準拠の基本点 × レベル） */
export function scoreForLines(lines: number, level: number): number {
  const base = [0, 100, 300, 500, 800][lines] ?? 0;
  return base * level;
}

/* レベルごとの落下間隔 (ms)。レベルが上がるほど速くなる */
export function dropInterval(level: number): number {
  return Math.max(60, Math.round(800 * Math.pow(0.82, level - 1)));
}

export interface TetrisDifficulty {
  id: string;
  label: string;
  startLevel: number;
}

export const TETRIS_DIFFICULTIES: TetrisDifficulty[] = [
  { id: "easy", label: "かんたん Lv1", startLevel: 1 },
  { id: "normal", label: "ふつう Lv5", startLevel: 5 },
  { id: "hard", label: "むずかしい Lv10", startLevel: 10 },
];

export function levelForLines(totalLines: number, startLevel: number): number {
  return startLevel + Math.floor(totalLines / 10);
}
