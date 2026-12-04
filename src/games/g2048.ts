// 2048 ロジック（UI 非依存の純粋モジュール）
// 盤面は number[size*size]（値はタイルの数字そのもの、0=空き）。
export interface G2048Difficulty {
  id: string;
  label: string;
  size: number;
}

export const G2048_DIFFICULTIES: G2048Difficulty[] = [
  { id: "easy", label: "かんたん 6×6", size: 6 },
  { id: "normal", label: "ふつう 5×5", size: 5 },
  { id: "hard", label: "むずかしい 4×4", size: 4 },
];

export type Direction = "left" | "right" | "up" | "down";

/* 1列を左へ詰めて合体させる。gained は合体で生まれた値の合計 */
export function moveLine(line: number[]): { line: number[]; gained: number } {
  const tiles = line.filter((v) => v !== 0);
  const out: number[] = [];
  let gained = 0;
  for (let i = 0; i < tiles.length; i++) {
    if (i + 1 < tiles.length && tiles[i] === tiles[i + 1]) {
      const merged = tiles[i] * 2;
      out.push(merged);
      gained += merged;
      i++; // 合体したタイルはこの手では再合体しない
    } else {
      out.push(tiles[i]);
    }
  }
  while (out.length < line.length) out.push(0);
  return { line: out, gained };
}

export interface MoveResult {
  board: number[];
  gained: number;
  moved: boolean;
}

/* 盤面全体を dir 方向へ動かす。元の盤面は変更しない */
export function move(board: number[], size: number, dir: Direction): MoveResult {
  const next = new Array<number>(size * size).fill(0);
  let gained = 0;
  for (let k = 0; k < size; k++) {
    // k 番目の行（left/right）または列（up/down）を進行方向順に取り出す
    const line: number[] = [];
    for (let j = 0; j < size; j++) {
      let idx: number;
      if (dir === "left") idx = k * size + j;
      else if (dir === "right") idx = k * size + (size - 1 - j);
      else if (dir === "up") idx = j * size + k;
      else idx = (size - 1 - j) * size + k;
      line.push(board[idx]);
    }
    const res = moveLine(line);
    gained += res.gained;
    for (let j = 0; j < size; j++) {
      let idx: number;
      if (dir === "left") idx = k * size + j;
      else if (dir === "right") idx = k * size + (size - 1 - j);
      else if (dir === "up") idx = j * size + k;
      else idx = (size - 1 - j) * size + k;
      next[idx] = res.line[j];
    }
  }
  const moved = next.some((v, i) => v !== board[i]);
  return { board: next, gained, moved };
}

/* 空きマスに 2（90%）か 4（10%）を1つ置いた新しい盤面を返す */
export function spawn(board: number[], rng: () => number = Math.random): number[] {
  const empty: number[] = [];
  board.forEach((v, i) => { if (v === 0) empty.push(i); });
  if (!empty.length) return board.slice();
  const next = board.slice();
  const idx = empty[Math.floor(rng() * empty.length)];
  next[idx] = rng() < 0.9 ? 2 : 4;
  return next;
}

export function initialBoard(size: number, rng: () => number = Math.random): number[] {
  let b = new Array<number>(size * size).fill(0);
  b = spawn(b, rng);
  b = spawn(b, rng);
  return b;
}

/* 動かせる手があるか（空き or 隣接する同値） */
export function canMove(board: number[], size: number): boolean {
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const v = board[y * size + x];
      if (v === 0) return true;
      if (x + 1 < size && board[y * size + x + 1] === v) return true;
      if (y + 1 < size && board[(y + 1) * size + x] === v) return true;
    }
  }
  return false;
}

export function maxTile(board: number[]): number {
  return board.reduce((a, b) => Math.max(a, b), 0);
}
