import { describe, it, expect } from "vitest";
import {
  AS_W, AS_H, AS_DIFFICULTIES, AS_ROCK_SCORE,
  createGame, stepGame,
} from "../src/games/asteroids.js";
import type { AsInput } from "../src/games/asteroids.js";

const zero = () => 0;
const idle: AsInput = { rotate: 0, thrust: false, fire: false };

describe("asteroids difficulties", () => {
  it("3段階あり、岩の数と速度が上がる", () => {
    expect(AS_DIFFICULTIES).toHaveLength(3);
    const [e, n, h] = AS_DIFFICULTIES;
    expect(e.rocks).toBeLessThan(n.rocks);
    expect(n.rocks).toBeLessThan(h.rocks);
    expect(e.speedMul).toBeLessThan(h.speedMul);
  });
  it("初期配置: 岩が難易度の数だけあり、自機から離れている", () => {
    let seed = 7;
    const lcg = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    for (const d of AS_DIFFICULTIES) {
      const s = createGame(d, lcg);
      expect(s.rocks).toHaveLength(d.rocks);
      for (const r of s.rocks) {
        const dist = Math.hypot(r.x - s.ship.x, r.y - s.ship.y);
        expect(dist).toBeGreaterThan(60);
      }
      expect(s.lives).toBe(3);
    }
  });
});

describe("asteroids ship", () => {
  it("回転と推進で進む", () => {
    const d = AS_DIFFICULTIES[1];
    const s = createGame(d, zero);
    s.rocks = [];
    const x0 = s.ship.x, y0 = s.ship.y;
    stepGame(s, d, 0.5, { rotate: 0, thrust: true, fire: false }, zero);
    // 初期角度は上向き → y が減る
    expect(s.ship.y).toBeLessThan(y0);
    expect(s.ship.x).toBeCloseTo(x0, 1);
    const ang = s.ship.angle;
    stepGame(s, d, 0.5, { rotate: 1, thrust: false, fire: false }, zero);
    expect(s.ship.angle).toBeGreaterThan(ang);
  });
  it("端でラップアラウンドする", () => {
    const d = AS_DIFFICULTIES[1];
    const s = createGame(d, zero);
    s.rocks = [{ x: 100, y: 100, vx: 0, vy: 0, size: 1, rot: 0 }];
    s.ship.x = 2;
    s.ship.y = 100;
    s.ship.vx = -300;
    s.ship.vy = 0;
    stepGame(s, d, 0.1, idle, zero);
    expect(s.ship.x).toBeGreaterThan(AS_W - 40);
  });
  it("発射すると弾が出て、寿命で消える", () => {
    const d = AS_DIFFICULTIES[1];
    const s = createGame(d, zero);
    s.rocks = [{ x: 30, y: 30, vx: 0, vy: 0, size: 1, rot: 0 }];
    stepGame(s, d, 0.05, { rotate: 0, thrust: false, fire: true }, zero);
    expect(s.bullets.length).toBe(1);
    for (let i = 0; i < 30; i++) stepGame(s, d, 0.05, idle, zero);
    expect(s.bullets.length).toBe(0);
  });
});

describe("asteroids collisions", () => {
  it("弾が大岩に当たると中岩2つに割れてスコア加算", () => {
    const d = AS_DIFFICULTIES[1];
    const s = createGame(d, zero);
    s.rocks = [{ x: 200, y: 180, vx: 0, vy: 0, size: 3, rot: 0 }];
    s.bullets = [{ x: 200, y: 180, vx: 0, vy: 0, life: 0.5 }];
    stepGame(s, d, 0.01, idle, zero);
    expect(s.score).toBe(AS_ROCK_SCORE[3]);
    expect(s.rocks).toHaveLength(2);
    expect(s.rocks.every((r) => r.size === 2)).toBe(true);
  });
  it("小岩は割れずに消える。全消しで次ウェーブ", () => {
    const d = AS_DIFFICULTIES[1];
    const s = createGame(d, zero);
    s.rocks = [{ x: 200, y: 180, vx: 0, vy: 0, size: 1, rot: 0 }];
    s.bullets = [{ x: 200, y: 180, vx: 0, vy: 0, life: 0.5 }];
    stepGame(s, d, 0.01, idle, zero);
    expect(s.score).toBe(AS_ROCK_SCORE[1]);
    expect(s.wave).toBe(2);
    expect(s.rocks.length).toBe(d.rocks + 1);
  });
  it("岩に当たるとライフ減＋無敵時間。0でゲームオーバー", () => {
    const d = AS_DIFFICULTIES[1];
    const s = createGame(d, zero);
    s.rocks = [{ x: s.ship.x, y: s.ship.y, vx: 0, vy: 0, size: 3, rot: 0 }];
    stepGame(s, d, 0.01, idle, zero);
    expect(s.lives).toBe(2);
    expect(s.invincible).toBeGreaterThan(0);
    // 無敵中は当たらない
    s.rocks = [{ x: s.ship.x, y: s.ship.y, vx: 0, vy: 0, size: 3, rot: 0 }];
    stepGame(s, d, 0.01, idle, zero);
    expect(s.lives).toBe(2);
    // 無敵を解除して2回当たれば終わり
    s.invincible = 0;
    stepGame(s, d, 0.01, idle, zero);
    expect(s.lives).toBe(1);
    s.invincible = 0;
    s.rocks = [{ x: s.ship.x, y: s.ship.y, vx: 0, vy: 0, size: 3, rot: 0 }];
    stepGame(s, d, 0.01, idle, zero);
    expect(s.phase).toBe("over");
  });
});
