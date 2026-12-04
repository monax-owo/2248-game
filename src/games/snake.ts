// スネーク ロジック（UI 非依存の純粋モジュール）
// 状態は { snake: 先頭が頭の座標列, dir, food, score, alive }。
// step で1マス進む。壁・自分に当たれば死亡、餌を食べれば伸びてスコア加算。
export interface SnPoint { x: number; y: number }
export type SnDir = "up" | "down" | "left" | "right";

export interface SnDifficulty {
  id: string;
  label: string;
  tickMs: number;
}

export const SN_DIFFICULTIES: SnDifficulty[] = [
  { id: "easy", label: "ゆっくり", tickMs: 180 },
  { id: "normal", label: "ふつう", tickMs: 130 },
  { id: "hard", label: "はやい", tickMs: 90 },
];

export const SN_COLS = 17;
export const SN_ROWS = 15;

export interface SnState {
  snake: SnPoint[];
  dir: SnDir;
  food: SnPoint;
  score: number;
  alive: boolean;
  won: boolean; // 盤面を埋め尽くした
}

const DELTA: Record<SnDir, SnPoint> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

export function isOpposite(a: SnDir, b: SnDir): boolean {
  return DELTA[a].x + DELTA[b].x === 0 && DELTA[a].y + DELTA[b].y === 0;
}

export function spawnFood(snake: SnPoint[], cols: number, rows: number, rng: () => number): SnPoint | null {
  const taken = new Set(snake.map((p) => p.y * cols + p.x));
  const free: number[] = [];
  for (let i = 0; i < cols * rows; i++) if (!taken.has(i)) free.push(i);
  if (free.length === 0) return null;
  const idx = free[Math.floor(rng() * free.length)];
  return { x: idx % cols, y: Math.floor(idx / cols) };
}

export function createGame(cols: number = SN_COLS, rows: number = SN_ROWS, rng: () => number = Math.random): SnState {
  const cy = Math.floor(rows / 2);
  const cx = Math.floor(cols / 2);
  const snake: SnPoint[] = [
    { x: cx, y: cy },
    { x: cx - 1, y: cy },
    { x: cx - 2, y: cy },
  ];
  const food = spawnFood(snake, cols, rows, rng) ?? { x: 0, y: 0 };
  return { snake, dir: "right", food, score: 0, alive: true, won: false };
}

/* 1ステップ進める。dir は要求方向（逆向きは無視される） */
export function stepGame(
  state: SnState,
  dir: SnDir,
  cols: number = SN_COLS,
  rows: number = SN_ROWS,
  rng: () => number = Math.random,
): SnState {
  if (!state.alive || state.won) return state;
  const useDir = state.snake.length > 1 && isOpposite(dir, state.dir) ? state.dir : dir;
  const d = DELTA[useDir];
  const head = state.snake[0];
  const next: SnPoint = { x: head.x + d.x, y: head.y + d.y };
  // 壁
  if (next.x < 0 || next.x >= cols || next.y < 0 || next.y >= rows) {
    return { ...state, dir: useDir, alive: false };
  }
  const eats = next.x === state.food.x && next.y === state.food.y;
  // 自分の体（食べない場合は尾が抜けるので、尾を除いて判定）
  const bodyToCheck = eats ? state.snake : state.snake.slice(0, -1);
  if (bodyToCheck.some((p) => p.x === next.x && p.y === next.y)) {
    return { ...state, dir: useDir, alive: false };
  }
  const newSnake = [next, ...state.snake];
  if (!eats) {
    newSnake.pop();
    return { ...state, snake: newSnake, dir: useDir };
  }
  const food = spawnFood(newSnake, cols, rows, rng);
  if (!food) {
    return { ...state, snake: newSnake, dir: useDir, score: state.score + 1, won: true };
  }
  return { ...state, snake: newSnake, dir: useDir, food, score: state.score + 1 };
}
