import { describe, it, expect } from "vitest";
import {
  PG_W, PG_H, PG_DIFFICULTIES, PG_WIN_SCORE,
  createGame, stepGame, moveCpu, serve,
} from "../src/games/pong.js";

const zero = () => 0; // 決定的 rng（角度0）

describe("pong difficulties", () => {
  it("3段階あり、ボール速度とCPU精度が上がる", () => {
    expect(PG_DIFFICULTIES).toHaveLength(3);
    const [e, n, h] = PG_DIFFICULTIES;
    expect(e.ballSpeed).toBeLessThan(n.ballSpeed);
    expect(n.ballSpeed).toBeLessThan(h.ballSpeed);
    expect(e.cpuSpeed).toBeLessThan(n.cpuSpeed);
    expect(n.cpuSpeed).toBeLessThan(h.cpuSpeed);
    expect(e.cpuDeadzone).toBeGreaterThan(h.cpuDeadzone);
  });
});

describe("pong physics", () => {
  it("ボールが上下の壁で反射する", () => {
    const d = PG_DIFFICULTIES[1];
    const s = createGame(d, zero);
    s.ball = { x: PG_W / 2, y: 10, vx: 0, vy: -300 };
    stepGame(s, d, 0.1, null);
    expect(s.ball.vy).toBeGreaterThan(0);
    expect(s.ball.y).toBeGreaterThanOrEqual(7);
  });

  it("プレイヤーパドルに当たると反射して加速する", () => {
    const d = PG_DIFFICULTIES[1];
    const s = createGame(d, zero);
    s.ball = { x: 40, y: PG_H / 2, vx: -200, vy: 0 };
    s.playerY = PG_H / 2;
    const before = Math.abs(s.ball.vx);
    stepGame(s, d, 0.1, null);
    expect(s.ball.vx).toBeGreaterThan(0);
    expect(Math.hypot(s.ball.vx, s.ball.vy)).toBeGreaterThan(before);
  });

  it("パドルをすり抜けると相手の得点になり、先取で勝利", () => {
    const d = PG_DIFFICULTIES[1];
    const s = createGame(d, zero);
    s.playerY = 10; // わざと外す
    for (let i = 0; i < PG_WIN_SCORE; i++) {
      s.ball = { x: 30, y: PG_H - 20, vx: -400, vy: 0 };
      s.phase = "playing";
      const ev = stepGame(s, d, 0.2, null);
      expect(ev).toBe("cpu");
    }
    expect(s.cpuScore).toBe(PG_WIN_SCORE);
    expect(s.phase).toBe("over");
    expect(s.winner).toBe("cpu");
  });

  it("得点後は中央から再サーブされる", () => {
    const d = PG_DIFFICULTIES[1];
    const s = createGame(d, zero);
    serve(s, d, 1, zero);
    expect(s.ball.x).toBe(PG_W / 2);
    expect(s.ball.vx).toBeGreaterThan(0);
  });
});

describe("pong cpu", () => {
  it("deadzone 内では動かず、外では速度上限で追う", () => {
    const d = PG_DIFFICULTIES[1];
    const s = createGame(d, zero);
    s.cpuY = 100;
    s.ball.y = 100 + d.cpuDeadzone - 1;
    moveCpu(s, d, 0.016);
    expect(s.cpuY).toBe(100);
    s.ball.y = 300;
    moveCpu(s, d, 0.1);
    expect(s.cpuY).toBeCloseTo(100 + d.cpuSpeed * 0.1, 5);
  });
  it("パドルがフィールド外に出ない", () => {
    const d = PG_DIFFICULTIES[2];
    const s = createGame(d, zero);
    s.cpuY = PG_H / 2;
    s.ball.y = 0;
    for (let i = 0; i < 100; i++) moveCpu(s, d, 0.05);
    expect(s.cpuY).toBeGreaterThanOrEqual(s.paddleH / 2);
  });
});
