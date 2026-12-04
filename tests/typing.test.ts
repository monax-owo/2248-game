// ローマ字タイピング ロジックテスト
import { describe, it, expect } from "vitest";
import {
  TP_WORDS, TP_DIFFICULTIES, wordsFor, pickWord, calcWpm, calcAccuracy,
} from "../src/games/typing.js";

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("単語リスト", () => {
  it("ローマ字は小文字アルファベットのみ、重複なし", () => {
    for (const w of TP_WORDS) {
      expect(w.romaji).toMatch(/^[a-z]+$/);
      expect(w.ja.length).toBeGreaterThan(0);
    }
    expect(new Set(TP_WORDS.map((w) => w.romaji)).size).toBe(TP_WORDS.length);
  });
  it("各難易度に10語以上の候補がある", () => {
    for (const d of TP_DIFFICULTIES) {
      const list = wordsFor(d);
      expect(list.length).toBeGreaterThanOrEqual(10);
      expect(list.every((w) => w.romaji.length >= d.minLen && w.romaji.length <= d.maxLen)).toBe(true);
    }
  });
  it("難易度プリセットは3段階", () => {
    expect(TP_DIFFICULTIES.map((d) => [d.minLen, d.maxLen, d.durationSec])).toEqual([
      [3, 5, 60],
      [5, 7, 60],
      [7, 12, 45],
    ]);
  });
});

describe("pickWord", () => {
  it("直前の単語を避ける（1000試行）", () => {
    const rng = mulberry32(4);
    const list = wordsFor(TP_DIFFICULTIES[0]);
    const prev = list[0];
    for (let t = 0; t < 1000; t++) {
      expect(pickWord(list, prev, rng)).not.toBe(prev);
    }
  });
  it("候補が1つならそれを返す", () => {
    const only = [TP_WORDS[0]];
    expect(pickWord(only, TP_WORDS[0])).toBe(TP_WORDS[0]);
  });
});

describe("スコア計算", () => {
  it("WPM は 正打/5/分", () => {
    expect(calcWpm(300, 60)).toBe(60);
    expect(calcWpm(150, 30)).toBe(60);
    expect(calcWpm(0, 60)).toBe(0);
    expect(calcWpm(100, 0)).toBe(0);
  });
  it("正確率は %（小数1桁）", () => {
    expect(calcAccuracy(90, 100)).toBe(90);
    expect(calcAccuracy(1, 3)).toBe(33.3);
    expect(calcAccuracy(0, 0)).toBe(100);
  });
});
