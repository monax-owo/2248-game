// 15パズル ロジックテスト
import { describe, it, expect } from "vitest";
import {
  FIFTEEN_DIFFICULTIES, solvedState, isSolved, blankIndex,
  slidableIndices, moveTile, generate, isSolvable,
} from "../src/games/fifteen.js";

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("基本操作", () => {
  it("完成状態の判定と空き位置", () => {
    const s = solvedState(4);
    expect(isSolved(s)).toBe(true);
    expect(blankIndex(s)).toBe(15);
    expect(s.slice(0, 4)).toEqual([1, 2, 3, 4]);
  });
  it("隅の空きからは2方向だけスライドできる", () => {
    expect(slidableIndices(solvedState(4), 4).sort()).toEqual([11, 14]);
    expect(slidableIndices(solvedState(3), 3).sort()).toEqual([5, 7]);
  });
  it("隣接タイルのスライドで空きが移る", () => {
    const s = solvedState(3);
    const next = moveTile(s, 3, 7)!;
    expect(next[7]).toBe(0);
    expect(next[8]).toBe(8);
    expect(isSolved(next)).toBe(false);
    // 元の状態は不変
    expect(isSolved(s)).toBe(true);
  });
  it("同じ列のタイルはまとめてずらせる", () => {
    const s = solvedState(4); // 空きは (3,3)
    const next = moveTile(s, 4, 3)!; // (0,3) の 4 を下へ
    expect(next[3]).toBe(0);
    expect(next[7]).toBe(4);
    expect(next[11]).toBe(8);
    expect(next[15]).toBe(12);
  });
  it("斜め位置のタイルや空き自身は動かせない", () => {
    const s = solvedState(3);
    expect(moveTile(s, 3, 0)).toBeNull();
    expect(moveTile(s, 3, 8)).toBeNull();
  });
  it("スライドの往復で元に戻る", () => {
    const s = solvedState(4);
    const a = moveTile(s, 4, 14)!;
    const b = moveTile(a, 4, 15)!;
    expect(b).toEqual(s);
  });
});

describe("generate", () => {
  it("生成盤面は順列で、未完成で、解可能（各サイズ200試行）", () => {
    for (const d of FIFTEEN_DIFFICULTIES) {
      const rng = mulberry32(d.size * 17);
      for (let t = 0; t < 200; t++) {
        const s = generate(d.size, d.scrambles, rng);
        expect(s.length).toBe(d.size * d.size);
        expect(new Set(s).size).toBe(d.size * d.size);
        expect(isSolved(s)).toBe(false);
        expect(isSolvable(s, d.size)).toBe(true);
      }
    }
  });
  it("解可能性の不変条件: 完成は解可能、1枚入替は解けない（偶数幅）", () => {
    const s = solvedState(4);
    expect(isSolvable(s, 4)).toBe(true);
    const swapped = s.slice();
    [swapped[0], swapped[1]] = [swapped[1], swapped[0]];
    expect(isSolvable(swapped, 4)).toBe(false);
  });
  it("難易度はサイズ3段階", () => {
    expect(FIFTEEN_DIFFICULTIES.map((d) => d.size)).toEqual([3, 4, 5]);
  });
});
