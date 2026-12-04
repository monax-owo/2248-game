// 氷のスライドパズル ロジックテスト
import { describe, it, expect } from "vitest";
import {
  IS_DIFFICULTIES, IS_DIRS,
  isWall, slideStop, solve, generate,
} from "../src/games/iceslide.js";

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const openBoard = (size: number) => new Array<boolean>(size * size).fill(false);

describe("slideStop", () => {
  it("壁も端もなければ盤端まで滑る", () => {
    const w = openBoard(5);
    expect(slideStop(w, 5, 20, "right")).toBe(24); // 左下→右下
    expect(slideStop(w, 5, 20, "up")).toBe(0);     // 左下→左上
  });
  it("壁の手前で止まる", () => {
    const w = openBoard(5);
    w[22] = true; // (2,4) に壁
    expect(slideStop(w, 5, 20, "right")).toBe(21);
  });
  it("隣が壁なら動けない", () => {
    const w = openBoard(5);
    w[21] = true;
    expect(slideStop(w, 5, 20, "right")).toBe(20);
  });
  it("盤外は壁扱い", () => {
    const w = openBoard(5);
    expect(isWall(w, 5, -1, 0)).toBe(true);
    expect(isWall(w, 5, 0, 5)).toBe(true);
    expect(isWall(w, 5, 0, 0)).toBe(false);
  });
});

describe("solve", () => {
  it("空盤面は2手で解ける", () => {
    const w = openBoard(5);
    const sol = solve(w, 5, 20, 4);
    expect(sol).not.toBeNull();
    expect(sol!.length).toBe(2);
    let pos = 20;
    for (const dir of sol!) pos = slideStop(w, 5, pos, dir);
    expect(pos).toBe(4);
  });
  it("到達できない配置は null", () => {
    const w = openBoard(5);
    // ゴール(右上)の左と下を壁で塞ぐと、止まることができない
    w[3] = true;  // ゴールの左
    w[9] = true;  // ゴールの下
    expect(solve(w, 5, 20, 4)).toBeNull();
  });
  it("解を再生するとゴールに止まる", () => {
    const rng = mulberry32(5);
    const p = generate(8, 0.16, 4, rng);
    let pos = p.start;
    for (const dir of p.solution) pos = slideStop(p.walls, 8, pos, dir);
    expect(pos).toBe(p.goal);
  });
});

describe("generate", () => {
  it("各難易度で解が存在し、長さ下限を満たす（50試行）", () => {
    for (const d of IS_DIFFICULTIES) {
      const rng = mulberry32(d.size * 53);
      for (let t = 0; t < 50; t++) {
        const p = generate(d.size, d.density, d.minMoves, rng);
        expect(p.walls[p.start]).toBe(false);
        expect(p.walls[p.goal]).toBe(false);
        expect(p.start).not.toBe(p.goal);
        const sol = solve(p.walls, d.size, p.start, p.goal);
        expect(sol).not.toBeNull();
        expect(sol!.length).toBeGreaterThanOrEqual(d.minMoves);
        expect(sol).toEqual(p.solution); // 生成時の最短解と一致
        // 再生でゴール到達
        let pos = p.start;
        for (const dir of sol!) pos = slideStop(p.walls, d.size, pos, dir);
        expect(pos).toBe(p.goal);
      }
    }
  });
  it("難易度プリセットは3段階", () => {
    expect(IS_DIFFICULTIES.map((d) => [d.size, d.density, d.minMoves])).toEqual([
      [6, 0.12, 3],
      [8, 0.16, 4],
      [10, 0.20, 5],
    ]);
    expect(IS_DIRS).toEqual(["up", "down", "left", "right"]);
  });
});
