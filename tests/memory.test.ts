// 神経衰弱 ロジックテスト
import { describe, it, expect } from "vitest";
import {
  MM_DIFFICULTIES, MM_GLYPHS, createDeck, isPair, matchedPairs, isCleared,
} from "../src/games/memory.js";

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("デッキ生成", () => {
  it("全難易度で各値がちょうど2枚ずつ", () => {
    for (const d of MM_DIFFICULTIES) {
      const deck = createDeck(d.pairs, mulberry32(11));
      expect(deck).toHaveLength(d.pairs * 2);
      const counts = new Map<number, number>();
      for (const v of deck) counts.set(v, (counts.get(v) ?? 0) + 1);
      for (let v = 1; v <= d.pairs; v++) expect(counts.get(v)).toBe(2);
    }
  });
  it("同じシードでは同じ並びになる（決定的）", () => {
    expect(createDeck(8, mulberry32(42))).toEqual(createDeck(8, mulberry32(42)));
    expect(createDeck(8, mulberry32(42))).not.toEqual(createDeck(8, mulberry32(43)));
  });
  it("絵柄が最大ペア数ぶん用意されている", () => {
    const maxPairs = Math.max(...MM_DIFFICULTIES.map((d) => d.pairs));
    expect(MM_GLYPHS.length).toBeGreaterThanOrEqual(maxPairs);
  });
});

describe("ペア判定", () => {
  it("同値ならペア、異なれば外れ", () => {
    expect(isPair(3, 3)).toBe(true);
    expect(isPair(3, 4)).toBe(false);
  });
  it("進捗とクリア判定", () => {
    const m = new Set([0, 5]);
    expect(matchedPairs(m, 6)).toBe(1);
    expect(isCleared(m, 6)).toBe(false);
    const all = new Set([...Array(12).keys()]);
    expect(isCleared(all, 6)).toBe(true);
    expect(matchedPairs(all, 6)).toBe(6);
  });
});
