import { describe, it, expect } from "vitest";
import {
  IV_W, IV_DIFFICULTIES, IV_ROW_SCORE, IV_GROUND_Y, IV_ENEMY_H,
  createGame, stepGame, enemyPos, aliveCount, currentMoveInterval,
} from "../src/games/invaders.js";
import type { IvInput } from "../src/games/invaders.js";

const zero = () => 0;
const idle: IvInput = { move: 0, fire: false };

describe("invaders difficulties", () => {
  it("3段階あり、編隊速度と敵弾頻度が上がる", () => {
    expect(IV_DIFFICULTIES).toHaveLength(3);
    const [e, n, h] = IV_DIFFICULTIES;
    expect(e.moveIntervalMs).toBeGreaterThan(n.moveIntervalMs);
    expect(n.moveIntervalMs).toBeGreaterThan(h.moveIntervalMs);
    expect(e.fireProb).toBeLessThan(h.fireProb);
  });
  it("初期編隊は全員生存", () => {
    const s = createGame(IV_DIFFICULTIES[1]);
    expect(aliveCount(s)).toBe(32);
    expect(s.lives).toBe(3);
  });
});

describe("invaders formation", () => {
  it("時間で横移動し、端で下がって反転する", () => {
    const d = IV_DIFFICULTIES[1];
    const s = createGame(d);
    const x0 = s.formX;
    stepGame(s, d, currentMoveInterval(s, d) / 1000 + 0.01, idle, zero);
    expect(s.formX).toBeGreaterThan(x0);
    // 右端まで進ませる
    const y0 = s.formY;
    for (let i = 0; i < 200 && s.formY === y0; i++) {
      stepGame(s, d, 0.2, idle, zero);
    }
    expect(s.formY).toBeGreaterThan(y0);
    expect(s.dirX).toBe(-1);
  });
  it("残りが減ると移動間隔が短くなる", () => {
    const d = IV_DIFFICULTIES[1];
    const s = createGame(d);
    const full = currentMoveInterval(s, d);
    s.alive = s.alive.map((_, i) => i < 4);
    expect(currentMoveInterval(s, d)).toBeLessThan(full);
  });
  it("編隊が地上に届くとゲームオーバー", () => {
    const d = IV_DIFFICULTIES[1];
    const s = createGame(d);
    const p = enemyPos(s, 0, 3);
    s.formY += IV_GROUND_Y - (p.y + IV_ENEMY_H) + 1;
    stepGame(s, d, 0.01, idle, zero);
    expect(s.phase).toBe("over");
  });
});

describe("invaders combat", () => {
  it("プレイヤーの弾が敵に当たるとスコア加算", () => {
    const d = IV_DIFFICULTIES[1];
    const s = createGame(d);
    const p = enemyPos(s, 2, 3); // 最下段
    s.playerX = p.x + 14;
    stepGame(s, d, 0.01, { move: 0, fire: true }, zero);
    expect(s.bullet).not.toBeNull();
    // 弾が届くまで進める
    for (let i = 0; i < 100 && aliveCount(s) === 32; i++) {
      stepGame(s, d, 0.03, idle, zero);
    }
    expect(aliveCount(s)).toBe(31);
    expect(s.score).toBe(IV_ROW_SCORE[3]);
  });
  it("全滅すると次ウェーブになり編隊が復活する", () => {
    const d = { ...IV_DIFFICULTIES[1], moveIntervalMs: 1e9, fireProb: 0 };
    const s = createGame(d);
    s.alive = s.alive.map(() => false);
    s.alive[0] = true;
    const p = enemyPos(s, 0, 0);
    s.playerX = p.x + 14;
    stepGame(s, d, 0.01, { move: 0, fire: true }, zero);
    for (let i = 0; i < 200 && s.wave === 1; i++) stepGame(s, d, 0.03, idle, zero);
    expect(s.wave).toBe(2);
    expect(aliveCount(s)).toBe(32);
  });
  it("敵弾に当たるとライフ減、0でゲームオーバー", () => {
    const d = IV_DIFFICULTIES[1];
    const s = createGame(d);
    s.enemyBullets = [{ x: s.playerX, y: 320 }];
    stepGame(s, d, 0.1, idle, zero);
    expect(s.lives).toBe(2);
    s.lives = 1;
    s.enemyBullets = [{ x: s.playerX, y: 320 }];
    stepGame(s, d, 0.1, idle, zero);
    expect(s.phase).toBe("over");
  });
  it("プレイヤーはフィールド端で止まる", () => {
    const d = IV_DIFFICULTIES[1];
    const s = createGame(d);
    for (let i = 0; i < 50; i++) stepGame(s, d, 0.1, { move: -1, fire: false }, zero);
    expect(s.playerX).toBeGreaterThanOrEqual(18);
    expect(s.playerX).toBeLessThan(IV_W / 2);
  });
});
