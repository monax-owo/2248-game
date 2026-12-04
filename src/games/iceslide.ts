// 氷のスライドパズル ロジック（UI 非依存の純粋モジュール）
// 方向を選ぶと、壁か盤端にぶつかるまで滑り続ける。
// ゴールのマスにぴたりと止まればクリア。
// 生成は壁をランダム配置し、スライド到達可能性を BFS で検証して
// 解ける盤面だけを採用する（解の長さの下限も難易度ごとに要求する）。
export interface IsDifficulty {
  id: string;
  label: string;
  size: number;
  density: number;
  minMoves: number;
}

export const IS_DIFFICULTIES: IsDifficulty[] = [
  { id: "easy", label: "かんたん 6×6", size: 6, density: 0.12, minMoves: 3 },
  { id: "normal", label: "ふつう 8×8", size: 8, density: 0.16, minMoves: 4 },
  { id: "hard", label: "むずかしい 10×10", size: 10, density: 0.20, minMoves: 5 },
];

export type IsDir = "up" | "down" | "left" | "right";
export const IS_DIRS: IsDir[] = ["up", "down", "left", "right"];

const DELTA: Record<IsDir, [number, number]> = {
  up: [0, -1],
  down: [0, 1],
  left: [-1, 0],
  right: [1, 0],
};

export function isWall(walls: boolean[], size: number, x: number, y: number): boolean {
  if (x < 0 || x >= size || y < 0 || y >= size) return true;
  return walls[y * size + x];
}

/* pos から dir へ滑ったときの停止位置（index）。
   1マスも進めない場合は pos のまま。ゴールを通過しても止まらない。 */
export function slideStop(walls: boolean[], size: number, pos: number, dir: IsDir): number {
  const [dx, dy] = DELTA[dir];
  let x = pos % size, y = Math.floor(pos / size);
  for (;;) {
    const nx = x + dx, ny = y + dy;
    if (isWall(walls, size, nx, ny)) break;
    x = nx; y = ny;
  }
  return y * size + x;
}

/* BFS で最短解（方向の列）を返す。解けなければ null。 */
export function solve(
  walls: boolean[], size: number, start: number, goal: number,
): IsDir[] | null {
  if (start === goal) return [];
  const prev = new Map<number, { from: number; dir: IsDir }>();
  const visited = new Set<number>([start]);
  const queue = [start];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const dir of IS_DIRS) {
      const next = slideStop(walls, size, cur, dir);
      if (next === cur || visited.has(next)) continue;
      visited.add(next);
      prev.set(next, { from: cur, dir });
      if (next === goal) {
        const path: IsDir[] = [];
        let p = goal;
        while (p !== start) {
          const e = prev.get(p)!;
          path.unshift(e.dir);
          p = e.from;
        }
        return path;
      }
      queue.push(next);
    }
  }
  return null;
}

export interface IsPuzzle {
  walls: boolean[];
  start: number;
  goal: number;
  solution: IsDir[]; // 最短解
}

/* 盤面生成。スタートは左下、ゴールは右上（ともに壁にしない）。
   BFS で「ゴールに止まれる」ことと解の長さを検証し、満たす盤面だけ返す。 */
export function generate(
  size: number, density: number, minMoves: number, rng: () => number = Math.random,
): IsPuzzle {
  const start = (size - 1) * size + 0;
  const goal = size - 1;
  for (let attempt = 0; attempt < 500; attempt++) {
    const walls = new Array<boolean>(size * size).fill(false);
    for (let i = 0; i < walls.length; i++) {
      if (i === start || i === goal) continue;
      walls[i] = rng() < density;
    }
    const solution = solve(walls, size, start, goal);
    if (solution !== null && solution.length >= minMoves) {
      return { walls, start, goal, solution };
    }
  }
  // フォールバック（到達しない想定）: 壁なし盤面は「右→上」でゴールに止まれる
  const walls = new Array<boolean>(size * size).fill(false);
  const solution = solve(walls, size, start, goal) ?? [];
  return { walls, start, goal, solution };
}
