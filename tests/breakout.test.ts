// ブロック崩し ロジックテスト
import { describe, it, expect } from "vitest";
import {
  BK_DIFFICULTIES, BK_PADDLE_Y, BK_BALL_R, createGame, launch, setPaddle,
  stepGame, brickRect, bricksLeft,
} from "../src/games/breakout.js";
import type { BkState } from "../src/games/breakout.js";

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const diff = BK_DIFFICULTIES[1];

function playing(ball: Partial<BkState["ball"]>, extra: Partial<BkState> = {}): BkState {
  const s = createGame(diff);
  return {
    ...s, ...extra, phase: "playing",
    ball: { x: 50, y: 50, vx: 0, vy: -60, ...ball },
  };
}

describe("生成と発射", () => {
  it("ブロック40個・ready・ボールはパドルの上", () => {
    const s = createGame(diff);
    expect(bricksLeft(s.bricks)).toBe(40);
    expect(s.phase).toBe("ready");
    expect(s.ball.y).toBeLessThan(BK_PADDLE_Y);
    expect(s.lives).toBe(3);
  });
  it("発射すると上向きに動き出す／速度の大きさは難易度の速度", () => {
    const s = launch(createGame(diff), diff, mulberry32(1));
    expect(s.phase).toBe("playing");
    expect(s.ball.vy).toBeLessThan(0);
    expect(Math.hypot(s.ball.vx, s.ball.vy)).toBeCloseTo(diff.ballSpeed, 5);
  });
  it("パドル移動で ready のボールも付いてくる／端で止まる", () => {
    const s = setPaddle(createGame(diff), 999, diff);
    expect(s.paddleX).toBe(100 - diff.paddleWidth / 2);
    expect(s.ball.x).toBe(s.paddleX);
  });
});

describe("反射", () => {
  it("左壁で跳ね返る", () => {
    const s = playing({ x: 2, y: 50, vx: -60, vy: 0 });
    const n = stepGame(s, 0.05, diff);
    expect(n.ball.vx).toBeGreaterThan(0);
    expect(n.ball.x).toBeGreaterThanOrEqual(BK_BALL_R - 0.001);
  });
  it("天井で跳ね返る", () => {
    const s = playing({ x: 50, y: 2, vx: 0, vy: -60 });
    const n = stepGame(s, 0.05, diff);
    expect(n.ball.vy).toBeGreaterThan(0);
  });
  it("パドルの中心で当たると真上に、端だと斜めに返る", () => {
    const center = stepGame(playing({ x: 50, y: BK_PADDLE_Y - 2, vx: 0, vy: 60 }), 0.03, diff);
    expect(center.ball.vy).toBeLessThan(0);
    expect(Math.abs(center.ball.vx)).toBeLessThan(1);
    const edge = stepGame(playing({ x: 50 + diff.paddleWidth / 2 - 1, y: BK_PADDLE_Y - 2, vx: 0, vy: 60 }), 0.03, diff);
    expect(edge.ball.vy).toBeLessThan(0);
    expect(edge.ball.vx).toBeGreaterThan(10);
  });
});

describe("ブロックと落下", () => {
  it("ブロックに当たると消えてスコア+10、反射する", () => {
    const r = brickRect(10);
    const s = playing({ x: r.x + r.w / 2, y: r.y + r.h + BK_BALL_R + 0.5, vx: 0, vy: -60 });
    const n = stepGame(s, 0.02, diff);
    expect(n.bricks[10]).toBe(false);
    expect(n.score).toBe(10);
    expect(n.ball.vy).toBeGreaterThan(0);
    expect(bricksLeft(n.bricks)).toBe(39);
  });
  it("最後の1個を消すとクリア", () => {
    const bricks = new Array<boolean>(40).fill(false);
    bricks[10] = true;
    const r = brickRect(10);
    const s = playing({ x: r.x + r.w / 2, y: r.y + r.h + BK_BALL_R + 0.5, vx: 0, vy: -60 }, { bricks });
    const n = stepGame(s, 0.02, diff);
    expect(n.phase).toBe("clear");
  });
  it("下に落とすと残機が減って ready に戻る／0でゲームオーバー", () => {
    const s = playing({ x: 50, y: 99, vx: 0, vy: 60 }, { paddleX: 10 });
    const n1 = stepGame(s, 0.1, diff);
    expect(n1.lives).toBe(2);
    expect(n1.phase).toBe("ready");
    const n2 = stepGame({ ...n1, phase: "playing", ball: { x: 50, y: 99, vx: 0, vy: 60 }, lives: 1 }, 0.1, diff);
    expect(n2.lives).toBe(0);
    expect(n2.phase).toBe("over");
  });
  it("速いボールでもブロックをすり抜けない", () => {
    const hard = BK_DIFFICULTIES[2];
    const r = brickRect(20);
    const s = playing({ x: r.x + r.w / 2, y: r.y + r.h + BK_BALL_R + 1, vx: 0, vy: -hard.ballSpeed });
    const n = stepGame(s, 1 / 30, hard);
    expect(n.bricks[20]).toBe(false);
  });
});
