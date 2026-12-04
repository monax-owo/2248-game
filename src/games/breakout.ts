// ブロック崩し ロジック（UI 非依存の純粋モジュール）
// フィールドは 100×100 の相対座標。ボールは step(dt) で進み、
// 壁・パドル・ブロックで反射する。ブロック全消しでクリア、下に落とすと残機減。
export const BK_W = 100;
export const BK_H = 100;
export const BK_COLS = 8;
export const BK_ROWS = 5;
export const BK_PADDLE_Y = 92;
export const BK_BALL_R = 1.7;

export interface BkDifficulty {
  id: string;
  label: string;
  ballSpeed: number; // 単位/秒
  paddleWidth: number;
}

export const BK_DIFFICULTIES: BkDifficulty[] = [
  { id: "easy", label: "かんたん（遅・広）", ballSpeed: 52, paddleWidth: 28 },
  { id: "normal", label: "ふつう", ballSpeed: 68, paddleWidth: 23 },
  { id: "hard", label: "むずかしい（速・狭）", ballSpeed: 86, paddleWidth: 18 },
];

export interface BkState {
  ball: { x: number; y: number; vx: number; vy: number };
  paddleX: number; // 中心
  bricks: boolean[]; // BK_COLS × BK_ROWS、idx = row*COLS+col
  score: number;
  lives: number;
  phase: "ready" | "playing" | "over" | "clear";
}

export function brickRect(idx: number): { x: number; y: number; w: number; h: number } {
  const col = idx % BK_COLS, row = Math.floor(idx / BK_COLS);
  const margin = 4, gap = 1.2, top = 10, bh = 4.6;
  const bw = (BK_W - margin * 2 - gap * (BK_COLS - 1)) / BK_COLS;
  return { x: margin + col * (bw + gap), y: top + row * (bh + gap), w: bw, h: bh };
}

export function createGame(diff: BkDifficulty, lives: number = 3): BkState {
  return {
    ball: { x: 50, y: BK_PADDLE_Y - BK_BALL_R - 0.5, vx: 0, vy: 0 },
    paddleX: 50,
    bricks: new Array<boolean>(BK_COLS * BK_ROWS).fill(true),
    score: 0,
    lives,
    phase: "ready",
  };
}

/* 発射（ready → playing）。角度は少しランダムに振る */
export function launch(state: BkState, diff: BkDifficulty, rng: () => number = Math.random): BkState {
  if (state.phase !== "ready") return state;
  const angle = (rng() * 0.5 - 0.25); // 上方向±ばらつき
  const vx = diff.ballSpeed * Math.sin(angle * Math.PI);
  const vy = -Math.sqrt(Math.max(1, diff.ballSpeed * diff.ballSpeed - vx * vx));
  return { ...state, phase: "playing", ball: { ...state.ball, vx, vy } };
}

export function setPaddle(state: BkState, centerX: number, diff: BkDifficulty): BkState {
  const half = diff.paddleWidth / 2;
  const paddleX = Math.min(BK_W - half, Math.max(half, centerX));
  const ball = state.phase === "ready"
    ? { ...state.ball, x: paddleX, y: BK_PADDLE_Y - BK_BALL_R - 0.5 }
    : state.ball;
  return { ...state, paddleX, ball };
}

/* 1ステップ進める（dt 秒）。内部で小刻みに分割してすり抜けを防ぐ */
export function stepGame(state: BkState, dt: number, diff: BkDifficulty): BkState {
  if (state.phase !== "playing") return state;
  let s = state;
  const dist = Math.hypot(s.ball.vx, s.ball.vy) * dt;
  const n = Math.max(1, Math.ceil(dist / (BK_BALL_R * 0.8)));
  const sub = dt / n;
  for (let i = 0; i < n; i++) {
    s = stepOnce(s, sub, diff);
    if (s.phase !== "playing") break;
  }
  return s;
}

function stepOnce(state: BkState, dt: number, diff: BkDifficulty): BkState {
  let { x, y, vx, vy } = state.ball;
  x += vx * dt;
  y += vy * dt;
  // 壁
  if (x < BK_BALL_R) { x = BK_BALL_R; vx = Math.abs(vx); }
  if (x > BK_W - BK_BALL_R) { x = BK_W - BK_BALL_R; vx = -Math.abs(vx); }
  if (y < BK_BALL_R) { y = BK_BALL_R; vy = Math.abs(vy); }
  // 下に落下
  if (y > BK_H + BK_BALL_R) {
    const lives = state.lives - 1;
    if (lives <= 0) {
      return { ...state, lives: 0, phase: "over", ball: { x, y, vx: 0, vy: 0 } };
    }
    return {
      ...state,
      lives,
      phase: "ready",
      paddleX: state.paddleX,
      ball: { x: state.paddleX, y: BK_PADDLE_Y - BK_BALL_R - 0.5, vx: 0, vy: 0 },
    };
  }
  // パドル
  const half = diff.paddleWidth / 2;
  if (vy > 0 && y + BK_BALL_R >= BK_PADDLE_Y && y - BK_BALL_R <= BK_PADDLE_Y + 2.4 &&
      x >= state.paddleX - half - BK_BALL_R && x <= state.paddleX + half + BK_BALL_R) {
    const rel = Math.max(-1, Math.min(1, (x - state.paddleX) / half)); // -1..1
    const speed = Math.hypot(vx, vy);
    const maxAngle = (Math.PI * 70) / 180;
    const ang = rel * maxAngle;
    vx = speed * Math.sin(ang);
    vy = -speed * Math.cos(ang);
    y = BK_PADDLE_Y - BK_BALL_R - 0.1;
  }
  // ブロック
  let bricks = state.bricks;
  let score = state.score;
  let phase = state.phase;
  for (let i = 0; i < bricks.length; i++) {
    if (!bricks[i]) continue;
    const r = brickRect(i);
    if (x + BK_BALL_R > r.x && x - BK_BALL_R < r.x + r.w && y + BK_BALL_R > r.y && y - BK_BALL_R < r.y + r.h) {
      const next = bricks.slice();
      next[i] = false;
      bricks = next;
      score += 10;
      // 反射軸: 中心同士の重なりが小さい方
      const overlapX = Math.min(x + BK_BALL_R - r.x, r.x + r.w - (x - BK_BALL_R));
      const overlapY = Math.min(y + BK_BALL_R - r.y, r.y + r.h - (y - BK_BALL_R));
      if (overlapX < overlapY) vx = x < r.x + r.w / 2 ? -Math.abs(vx) : Math.abs(vx);
      else vy = y < r.y + r.h / 2 ? -Math.abs(vy) : Math.abs(vy);
      if (bricks.every((b) => !b)) phase = "clear";
      break;
    }
  }
  return { ...state, bricks, score, phase, ball: { x, y, vx, vy } };
}

export function bricksLeft(bricks: boolean[]): number {
  return bricks.filter(Boolean).length;
}
