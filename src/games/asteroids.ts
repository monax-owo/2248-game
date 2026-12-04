// アステロイド ロジック（UI 非依存の純粋モジュール）
// フィールドは 480×360 の論理座標、端はラップアラウンド。
// 弾で岩を割る（大→中→小）。全岩消去で次ウェーブ。ライフ制。
export const AS_W = 480;
export const AS_H = 360;
export const AS_SHIP_R = 9;
export const AS_BULLET_LIFE = 0.9; // 秒
export const AS_INVINCIBLE_SEC = 2;

export interface AsDifficulty {
  id: string;
  label: string;
  rocks: number;      // 初期の岩の数
  speedMul: number;   // 岩の速度倍率
}

export const AS_DIFFICULTIES: AsDifficulty[] = [
  { id: "easy", label: "かんたん 岩4・遅い", rocks: 4, speedMul: 0.7 },
  { id: "normal", label: "ふつう 岩5", rocks: 5, speedMul: 1.0 },
  { id: "hard", label: "むずかしい 岩7・速い", rocks: 7, speedMul: 1.35 },
];

export const AS_ROCK_R: Record<number, number> = { 3: 34, 2: 20, 1: 11 };
export const AS_ROCK_SCORE: Record<number, number> = { 3: 20, 2: 50, 1: 100 };

export interface AsRock { x: number; y: number; vx: number; vy: number; size: 1 | 2 | 3; rot: number }
export interface AsBullet { x: number; y: number; vx: number; vy: number; life: number }

export interface AsState {
  ship: { x: number; y: number; angle: number; vx: number; vy: number };
  bullets: AsBullet[];
  rocks: AsRock[];
  score: number;
  lives: number;
  wave: number;
  invincible: number; // 残り秒
  fireCooldown: number; // 次に撃てるまでの秒
  phase: "playing" | "over";
}

function wrap(v: number, max: number): number {
  return ((v % max) + max) % max;
}

export function spawnRock(
  s: AsState, diff: AsDifficulty, size: 1 | 2 | 3,
  rng: () => number, pos?: { x: number; y: number },
): AsRock {
  let x = pos?.x ?? 0;
  let y = pos?.y ?? 0;
  if (!pos) {
    // 自機から離れた位置に置く
    for (let i = 0; i < 20; i++) {
      x = rng() * AS_W;
      y = rng() * AS_H;
      const d = Math.hypot(x - s.ship.x, y - s.ship.y);
      if (d > 110) break;
    }
  }
  const ang = rng() * Math.PI * 2;
  const speed = (14 + rng() * 26) * diff.speedMul * (1 + (s.wave - 1) * 0.12);
  return {
    x, y,
    vx: Math.cos(ang) * speed,
    vy: Math.sin(ang) * speed,
    size,
    rot: rng() * Math.PI * 2,
  };
}

export function createGame(diff: AsDifficulty, rng: () => number = Math.random): AsState {
  const s: AsState = {
    ship: { x: AS_W / 2, y: AS_H / 2, angle: -Math.PI / 2, vx: 0, vy: 0 },
    bullets: [],
    rocks: [],
    score: 0,
    lives: 3,
    wave: 1,
    invincible: 0,
    fireCooldown: 0,
    phase: "playing",
  };
  for (let i = 0; i < diff.rocks; i++) s.rocks.push(spawnRock(s, diff, 3, rng));
  return s;
}

export interface AsInput { rotate: number; thrust: boolean; fire: boolean }

const FIRE_COOLDOWN = 0.16;

export function stepGame(
  s: AsState, diff: AsDifficulty, dt: number, input: AsInput,
  rng: () => number = Math.random,
): void {
  if (s.phase !== "playing") return;
  const ship = s.ship;
  ship.angle += input.rotate * 3.4 * dt;
  if (input.thrust) {
    ship.vx += Math.cos(ship.angle) * 190 * dt;
    ship.vy += Math.sin(ship.angle) * 190 * dt;
  }
  ship.vx *= Math.pow(0.4, dt);
  ship.vy *= Math.pow(0.4, dt);
  ship.x = wrap(ship.x + ship.vx * dt, AS_W);
  ship.y = wrap(ship.y + ship.vy * dt, AS_H);

  s.fireCooldown -= dt;
  if (input.fire && s.fireCooldown <= 0) {
    s.fireCooldown = FIRE_COOLDOWN;
    s.bullets.push({
      x: ship.x + Math.cos(ship.angle) * AS_SHIP_R,
      y: ship.y + Math.sin(ship.angle) * AS_SHIP_R,
      vx: Math.cos(ship.angle) * 330 + ship.vx * 0.4,
      vy: Math.sin(ship.angle) * 330 + ship.vy * 0.4,
      life: AS_BULLET_LIFE,
    });
  }

  for (const b of s.bullets) {
    b.x = wrap(b.x + b.vx * dt, AS_W);
    b.y = wrap(b.y + b.vy * dt, AS_H);
    b.life -= dt;
  }
  s.bullets = s.bullets.filter((b) => b.life > 0);

  for (const r of s.rocks) {
    r.x = wrap(r.x + r.vx * dt, AS_W);
    r.y = wrap(r.y + r.vy * dt, AS_H);
  }

  if (s.invincible > 0) s.invincible -= dt;

  // 弾 × 岩
  const deadBullets = new Set<AsBullet>();
  const deadRocks = new Set<AsRock>();
  const newRocks: AsRock[] = [];
  for (const b of s.bullets) {
    for (const r of s.rocks) {
      if (deadRocks.has(r)) continue;
      if (Math.hypot(b.x - r.x, b.y - r.y) < AS_ROCK_R[r.size]) {
        deadBullets.add(b);
        deadRocks.add(r);
        s.score += AS_ROCK_SCORE[r.size];
        if (r.size > 1) {
          for (let i = 0; i < 2; i++) {
            const child = spawnRock(s, diff, (r.size - 1) as 1 | 2, rng, { x: r.x, y: r.y });
            newRocks.push(child);
          }
        }
        break;
      }
    }
  }
  if (deadBullets.size) s.bullets = s.bullets.filter((b) => !deadBullets.has(b));
  if (deadRocks.size) {
    s.rocks = s.rocks.filter((r) => !deadRocks.has(r)).concat(newRocks);
  }

  // 自機 × 岩
  if (s.invincible <= 0) {
    for (const r of s.rocks) {
      if (Math.hypot(ship.x - r.x, ship.y - r.y) < AS_ROCK_R[r.size] + AS_SHIP_R - 3) {
        s.lives--;
        if (s.lives <= 0) {
          s.phase = "over";
        } else {
          ship.x = AS_W / 2;
          ship.y = AS_H / 2;
          ship.vx = 0;
          ship.vy = 0;
          s.invincible = AS_INVINCIBLE_SEC;
        }
        break;
      }
    }
  }

  // ウェーブクリア
  if (s.phase === "playing" && s.rocks.length === 0) {
    s.wave++;
    const n = diff.rocks + (s.wave - 1);
    for (let i = 0; i < n; i++) s.rocks.push(spawnRock(s, diff, 3, rng));
  }
}
