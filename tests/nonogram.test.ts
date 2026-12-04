// ノノグラム ロジックテスト
import { describe, it, expect } from "vitest";
import {
  NG_DIFFICULTIES, generatePattern, lineHints, computeHints, checkWin,
} from "../src/games/nonogram.js";

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("lineHints", () => {
  it("連続区間の長さを返す", () => {
    expect(lineHints([true, true, false, true, false])).toEqual([2, 1]);
    expect(lineHints([false, false, false])).toEqual([0]);
    expect(lineHints([true, true, true, true, true])).toEqual([5]);
    expect(lineHints([false, true, false, true, false])).toEqual([1, 1]);
    expect(lineHints([true, false, true, true, false, true])).toEqual([1, 2, 1]);
  });
});

describe("computeHints", () => {
  it("行・列ヒントが模様と一致する（既知パターン）", () => {
    // 3x3 の十字
    const pattern = [
      false, true, false,
      true, true, true,
      false, true, false,
    ];
    const h = computeHints(pattern, 3);
    expect(h.rows).toEqual([[1], [3], [1]]);
    expect(h.cols).toEqual([[1], [3], [1]]);
  });
  it("ランダム模様で 行ヒント合計 = 列ヒント合計 = 塗りマス数（200試行）", () => {
    const rng = mulberry32(21);
    for (let t = 0; t < 200; t++) {
      const size = [5, 10, 15][t % 3];
      const pattern = generatePattern(size, 0.55, rng);
      const h = computeHints(pattern, size);
      const filled = pattern.filter(Boolean).length;
      const rowSum = h.rows.flat().reduce((a, b) => a + b, 0);
      const colSum = h.cols.flat().reduce((a, b) => a + b, 0);
      expect(rowSum).toBe(filled);
      expect(colSum).toBe(filled);
      // 各行ヒントを独立に再計算して照合
      for (let r = 0; r < size; r++) {
        expect(h.rows[r]).toEqual(lineHints(pattern.slice(r * size, r * size + size)));
      }
    }
  });
});

describe("generatePattern", () => {
  it("サイズどおりで、全塗り・全空きの行列がない（各サイズ100試行）", () => {
    for (const size of [5, 10, 15]) {
      const rng = mulberry32(size * 7);
      for (let t = 0; t < 100; t++) {
        const p = generatePattern(size, 0.55, rng);
        expect(p.length).toBe(size * size);
        const filled = p.filter(Boolean).length;
        expect(filled).toBeGreaterThan(0);
        expect(filled).toBeLessThan(size * size);
        for (let k = 0; k < size; k++) {
          const row = p.slice(k * size, k * size + size);
          expect(row.some(Boolean)).toBe(true);
          expect(row.every(Boolean)).toBe(false);
          const col = Array.from({ length: size }, (_, r) => p[r * size + k]);
          expect(col.some(Boolean)).toBe(true);
          expect(col.every(Boolean)).toBe(false);
        }
      }
    }
  });
});

describe("checkWin", () => {
  it("模様と完全一致したときだけ true", () => {
    const pattern = [true, false, true, false];
    expect(checkWin(pattern, [true, false, true, false])).toBe(true);
    expect(checkWin(pattern, [true, false, false, false])).toBe(false);
    expect(checkWin(pattern, [true, true, true, false])).toBe(false);
    expect(checkWin(pattern, [false, false, false, false])).toBe(false);
  });
  it("難易度はグリッドサイズ3段階", () => {
    expect(NG_DIFFICULTIES.map((d) => d.size)).toEqual([5, 10, 15]);
  });
});
