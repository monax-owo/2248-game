// スネーク ロジックテスト
import { describe, it, expect } from "vitest";
import {
  SN_COLS, SN_ROWS, createGame, stepGame, spawnFood, isOpposite,
} from "../src/games/snake.js";
import type { SnState } from "../src/games/snake.js";

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("初期状態", () => {
  it("長さ3・右向き・餌は体の上に無い", () => {
    const s = createGame(SN_COLS, SN_ROWS, mulberry32(1));
    expect(s.snake).toHaveLength(3);
    expect(s.dir).toBe("right");
    expect(s.alive).toBe(true);
    expect(s.snake.some((p) => p.x === s.food.x && p.y === s.food.y)).toBe(false);
  });
});

describe("移動と成長", () => {
  it("通常移動は長さ不変で頭が進む", () => {
    const s0 = createGame(SN_COLS, SN_ROWS, mulberry32(2));
    const s1 = stepGame(s0, "right", SN_COLS, SN_ROWS, mulberry32(3));
    expect(s1.snake).toHaveLength(3);
    expect(s1.snake[0]).toEqual({ x: s0.snake[0].x + 1, y: s0.snake[0].y });
    expect(s1.score).toBe(0);
  });
  it("餌を食べると伸びてスコア+1、新しい餌が出る", () => {
    const base = createGame(SN_COLS, SN_ROWS, mulberry32(4));
    const s0: SnState = { ...base, food: { x: base.snake[0].x + 1, y: base.snake[0].y } };
    const s1 = stepGame(s0, "right", SN_COLS, SN_ROWS, mulberry32(5));
    expect(s1.snake).toHaveLength(4);
    expect(s1.score).toBe(1);
    expect(s1.snake.some((p) => p.x === s1.food.x && p.y === s1.food.y)).toBe(false);
  });
  it("逆向きの入力は無視される", () => {
    const s0 = createGame(SN_COLS, SN_ROWS, mulberry32(6));
    const s1 = stepGame(s0, "left", SN_COLS, SN_ROWS, mulberry32(7));
    expect(s1.dir).toBe("right");
    expect(s1.snake[0].x).toBe(s0.snake[0].x + 1);
    expect(isOpposite("up", "down")).toBe(true);
    expect(isOpposite("up", "left")).toBe(false);
  });
});

describe("死亡判定", () => {
  it("壁に当たると死ぬ", () => {
    const base = createGame(SN_COLS, SN_ROWS, mulberry32(8));
    const s0: SnState = { ...base, snake: [{ x: SN_COLS - 1, y: 5 }, { x: SN_COLS - 2, y: 5 }, { x: SN_COLS - 3, y: 5 }], dir: "right" };
    const s1 = stepGame(s0, "right", SN_COLS, SN_ROWS, mulberry32(9));
    expect(s1.alive).toBe(false);
  });
  it("自分の体に当たると死ぬ（尾の抜け先は除く）", () => {
    const base = createGame(6, 6, mulberry32(10));
    // U字型: 頭が自分の胴体に向かう
    const s0: SnState = {
      ...base,
      snake: [
        { x: 2, y: 1 }, { x: 2, y: 2 }, { x: 1, y: 2 }, { x: 1, y: 1 }, { x: 1, y: 0 },
      ],
      dir: "left",
      food: { x: 5, y: 5 },
    };
    const s1 = stepGame(s0, "left", 6, 6, mulberry32(11));
    expect(s1.alive).toBe(false);
  });
  it("死んだ後の step は状態を変えない", () => {
    const base = createGame(SN_COLS, SN_ROWS, mulberry32(12));
    const dead: SnState = { ...base, alive: false };
    expect(stepGame(dead, "up")).toBe(dead);
  });
});

describe("餌生成", () => {
  it("空きマスが1つだけならそこに出る／満杯なら null", () => {
    const snake = [];
    for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) {
      if (!(x === 2 && y === 2)) snake.push({ x, y });
    }
    expect(spawnFood(snake, 3, 3, mulberry32(1))).toEqual({ x: 2, y: 2 });
    snake.push({ x: 2, y: 2 });
    expect(spawnFood(snake, 3, 3, mulberry32(1))).toBeNull();
  });
});
