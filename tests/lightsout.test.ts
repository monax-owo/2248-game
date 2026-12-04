// ライツアウト ロジックテスト
import { describe, it, expect } from "vitest";
import {
  LO_DIFFICULTIES, toggleCell, applyPresses, isSolved, litCount, generate,
} from "../src/games/lightsout.js";

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const off = (n: number) => new Array<boolean>(n * n).fill(false);

describe("toggleCell", () => {
  it("中央は5セル、辺は4セル、隅は3セル反転する", () => {
    expect(litCount(toggleCell(off(3), 3, 4))).toBe(5);
    expect(litCount(toggleCell(off(3), 3, 1))).toBe(4);
    expect(litCount(toggleCell(off(3), 3, 0))).toBe(3);
    expect(litCount(toggleCell(off(3), 3, 8))).toBe(3);
  });
  it("反転する位置が正しい（隅）", () => {
    const s = toggleCell(off(3), 3, 0);
    expect(s[0]).toBe(true);
    expect(s[1]).toBe(true);
    expect(s[3]).toBe(true);
    expect(s[4]).toBe(false);
  });
  it("2回押すと元に戻る／元の配列は変更しない", () => {
    const base = off(4);
    base[5] = true;
    const once = toggleCell(base, 4, 5);
    expect(base[5]).toBe(true);
    expect(base[6]).toBe(false); // 元は不変
    expect(toggleCell(once, 4, 5)).toEqual(base);
  });
  it("押し順は可換（同じ集合なら順序によらず同じ盤面）", () => {
    const a = applyPresses(off(4), 4, [0, 5, 10, 15]);
    const b = applyPresses(off(4), 4, [15, 10, 5, 0]);
    expect(a).toEqual(b);
  });
});

describe("generate", () => {
  it("生成手順をたどれば必ず解ける（各難易度200試行）", () => {
    for (const d of LO_DIFFICULTIES) {
      const rng = mulberry32(d.size * 101);
      for (let trial = 0; trial < 200; trial++) {
        const { state, presses } = generate(d.size, d.presses, rng);
        expect(isSolved(state)).toBe(false);       // 初期状態は未クリア
        expect(litCount(state)).toBeGreaterThanOrEqual(2);
        const solved = applyPresses(state, d.size, presses);
        expect(isSolved(solved)).toBe(true);        // 解の存在
      }
    }
  });
  it("難易度プリセットはサイズと押し回数が増える3段階", () => {
    expect(LO_DIFFICULTIES.map((d) => [d.size, d.presses])).toEqual([
      [3, 3],
      [4, 6],
      [5, 10],
    ]);
  });
});
