// ハノイの塔 ロジック（UI 非依存の純粋モジュール）
// 円盤は大きさ 1..n（n が最大）。各棒は下→上の順の配列で表す。
// 大きい円盤の上に小さい円盤しか置けない。全部を別の棒へ移せばクリア。
export interface HnDifficulty {
  id: string;
  label: string;
  disks: number;
}

export const HN_DIFFICULTIES: HnDifficulty[] = [
  { id: "easy", label: "かんたん（3枚）", disks: 3 },
  { id: "normal", label: "ふつう（4枚）", disks: 4 },
  { id: "hard", label: "むずかしい（5枚）", disks: 5 },
];

export type Pegs = number[][];

export function createGame(disks: number): Pegs {
  const first: number[] = [];
  for (let d = disks; d >= 1; d--) first.push(d);
  return [first, [], []];
}

export function topDisk(pegs: Pegs, peg: number): number | null {
  const p = pegs[peg];
  return p.length ? p[p.length - 1] : null;
}

export function canMove(pegs: Pegs, from: number, to: number): boolean {
  if (from === to) return false;
  const disk = topDisk(pegs, from);
  if (disk == null) return false;
  const dest = topDisk(pegs, to);
  return dest == null || dest > disk;
}

/* 移動した新しい状態を返す。違法手は null */
export function move(pegs: Pegs, from: number, to: number): Pegs | null {
  if (!canMove(pegs, from, to)) return null;
  const next = pegs.map((p) => p.slice());
  const disk = next[from].pop()!;
  next[to].push(disk);
  return next;
}

export function minMoves(disks: number): number {
  return Math.pow(2, disks) - 1;
}

/* 最初の棒以外に全部そろえばクリア */
export function isSolved(pegs: Pegs, disks: number): boolean {
  return pegs[1].length === disks || pegs[2].length === disks;
}
