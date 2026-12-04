// ポン ロジック（UI 非依存の純粋モジュール）
// フィールドは 480×320 の論理座標。step(dtSec) で1フレーム進める。
// 左がプレイヤー、右が CPU。先取 WIN_SCORE 点で勝敗。
export const PG_W = 480;
export const PG_H = 320;
export const PG_PADDLE_W = 10;
export const PG_PADDLE_X = 14; // 左パドルの左端。右は対称。
export const PG_WIN_SCORE = 5;

export interface PgDifficulty {
  id: string;
  label: string;
  ballSpeed: number;   // 初速（単位/秒）
  speedUp: number;     // パドルに当たるごとの加速率
  cpuSpeed: number;    // CPUパドルの最大速度
  cpuDeadzone: number; // CPUが追随を止めるズレ幅（大きいほど弱い）
}

export const PG_DIFFICULTIES: PgDifficulty[] = [
  { id: "easy", label: "かんたん ゆっくり", ballSpeed: 230, speedUp: 1.03, cpuSpeed: 150, cpuDeadzone: 16 },
  { id: "normal", label: "ふつう", ballSpeed: 290, speedUp: 1.05, cpuSpeed: 235, cpuDeadzone: 9 },
  { id: "hard", label: "むずかしい 速い・精密", ballSpeed: 360, speedUp: 1.07, cpuSpeed: 330, cpuDeadzone: 4 },
];

export interface PgState {
  ball: { x: number; y: number; vx: number; vy: number };
  playerY: number; // パドル中心
  cpuY: number;
  paddleH: number;
  playerScore: number;
  cpuScore: number;
  phase: "playing" | "over";
  winner: "player" | "cpu" | null;
}

export function createGame(diff: PgDifficulty, rng: () => number = Math.random): PgState {
  const s: PgState = {
    ball: { x: PG_W / 2, y: PG_H / 2, vx: 0, vy: 0 },
    playerY: PG_H / 2,
    cpuY: PG_H / 2,
    paddleH: 64,
    playerScore: 0,
    cpuScore: 0,
    phase: "playing",
    winner: null,
  };
  serve(s, diff, rng() < 0.5 ? 1 : -1, rng);
  return s;
}

/* ボールを中央に戻して打ち直す。dirX は進む向き（1=右, -1=左）。 */
export function serve(s: PgState, diff: PgDifficulty, dirX: number, rng: () => number = Math.random): void {
  const angle = (rng() * 0.6 - 0.3); // -0.3..0.3 rad 相当の縦成分比
  const vx = diff.ballSpeed * dirX;
  const vy = diff.ballSpeed * angle;
  s.ball = { x: PG_W / 2, y: PG_H / 2, vx, vy };
}

function clampPaddle(y: number, h: number): number {
  return Math.max(h / 2, Math.min(PG_H - h / 2, y));
}

/* CPU パドルの移動（ボールへ追随、deadzone 内では動かない） */
export function moveCpu(s: PgState, diff: PgDifficulty, dt: number): void {
  const target = s.ball.y;
  const dy = target - s.cpuY;
  if (Math.abs(dy) <= diff.cpuDeadzone) return;
  const step = Math.sign(dy) * Math.min(Math.abs(dy), diff.cpuSpeed * dt);
  s.cpuY = clampPaddle(s.cpuY + step, s.paddleH);
}

/**
 * 1フレーム進める。playerTargetY があればプレイヤーパドルをその中心へ寄せる
 * （プレイヤー速度の上限つき）。得点が入ったら "player" / "cpu" を返す。
 */
export function stepGame(
  s: PgState,
  diff: PgDifficulty,
  dt: number,
  playerTargetY: number | null,
  playerSpeed: number = 560,
  rng: () => number = Math.random,
): "player" | "cpu" | null {
  if (s.phase !== "playing") return null;
  if (playerTargetY != null) {
    const dy = playerTargetY - s.playerY;
    const step = Math.sign(dy) * Math.min(Math.abs(dy), playerSpeed * dt);
    s.playerY = clampPaddle(s.playerY + step, s.paddleH);
  }
  moveCpu(s, diff, dt);

  const b = s.ball;
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  const r = 7;
  if (b.y < r) { b.y = r; b.vy = Math.abs(b.vy); }
  if (b.y > PG_H - r) { b.y = PG_H - r; b.vy = -Math.abs(b.vy); }

  const half = s.paddleH / 2;
  // 左パドル（プレイヤー）
  const leftFace = PG_PADDLE_X + PG_PADDLE_W;
  if (b.vx < 0 && b.x - r <= leftFace && b.x > PG_PADDLE_X && Math.abs(b.y - s.playerY) <= half + r) {
    b.x = leftFace + r;
    const off = (b.y - s.playerY) / half; // -1..1
    const speed = Math.min(Math.hypot(b.vx, b.vy) * diff.speedUp, 720);
    const ang = off * 0.9;
    const mag = Math.sqrt(Math.max(0.2, 1 - ang * ang));
    b.vx = speed * mag;
    b.vy = speed * ang;
  }
  // 右パドル（CPU）
  const rightFace = PG_W - PG_PADDLE_X - PG_PADDLE_W;
  if (b.vx > 0 && b.x + r >= rightFace && b.x < PG_W - PG_PADDLE_X && Math.abs(b.y - s.cpuY) <= half + r) {
    b.x = rightFace - r;
    const off = (b.y - s.cpuY) / half;
    const speed = Math.min(Math.hypot(b.vx, b.vy) * diff.speedUp, 720);
    const ang = off * 0.9;
    const mag = Math.sqrt(Math.max(0.2, 1 - ang * ang));
    b.vx = -speed * mag;
    b.vy = speed * ang;
  }

  if (b.x < -r) {
    s.cpuScore++;
    if (s.cpuScore >= PG_WIN_SCORE) { s.phase = "over"; s.winner = "cpu"; }
    else serve(s, diff, -1, rng);
    return "cpu";
  }
  if (b.x > PG_W + r) {
    s.playerScore++;
    if (s.playerScore >= PG_WIN_SCORE) { s.phase = "over"; s.winner = "player"; }
    else serve(s, diff, 1, rng);
    return "player";
  }
  return null;
}
