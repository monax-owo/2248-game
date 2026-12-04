// モグラたたき ロジック（UI 非依存の純粋モジュール）
// 穴から顔を出したモグラを制限時間内に叩く反射系ゲーム。
// ここでは難易度定義と「次に出す穴の選択」「得点」だけを担い、
// 時間管理はページ側が行う。
export interface WmDifficulty {
  id: string;
  label: string;
  holes: number;
  cols: number;
  durationSec: number;
  spawnMinMs: number;
  spawnMaxMs: number;
  upMs: number;
  maxConcurrent: number;
}

export const WM_DIFFICULTIES: WmDifficulty[] = [
  {
    id: "easy", label: "かんたん ゆっくり45秒", holes: 9, cols: 3,
    durationSec: 45, spawnMinMs: 800, spawnMaxMs: 1200, upMs: 1200, maxConcurrent: 2,
  },
  {
    id: "normal", label: "ふつう 40秒", holes: 12, cols: 4,
    durationSec: 40, spawnMinMs: 600, spawnMaxMs: 950, upMs: 950, maxConcurrent: 3,
  },
  {
    id: "hard", label: "むずかしい 速い30秒", holes: 16, cols: 4,
    durationSec: 30, spawnMinMs: 420, spawnMaxMs: 700, upMs: 700, maxConcurrent: 4,
  },
];

/* 1ヒットの得点 */
export const HIT_POINTS = 10;

/* 出現間隔を [spawnMinMs, spawnMaxMs] からランダムに決める */
export function nextSpawnDelay(d: WmDifficulty, rng: () => number = Math.random): number {
  return d.spawnMinMs + Math.floor(rng() * (d.spawnMaxMs - d.spawnMinMs + 1));
}

/* 現在出ていない穴からランダムに1つ選ぶ。空きがなければ -1。 */
export function pickHole(active: ReadonlySet<number>, holes: number, rng: () => number = Math.random): number {
  const free: number[] = [];
  for (let i = 0; i < holes; i++) if (!active.has(i)) free.push(i);
  if (free.length === 0) return -1;
  return free[Math.floor(rng() * free.length)];
}
