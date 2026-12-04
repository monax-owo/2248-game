import { describe, it, expect } from "vitest";
import {
  MJ_DIFFICULTIES, MJ_KIND_COUNT, buildSlots, generateGameRetry,
  freeTileIds, availablePairs, findHint, isStuck,
} from "../src/games/mahjong.js";
import type { MjTile } from "../src/games/mahjong.js";

// 決定的 RNG（mulberry32）
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("mahjong difficulties", () => {
  it("3段階あり、牌数が増えていく", () => {
    expect(MJ_DIFFICULTIES).toHaveLength(3);
    const counts = MJ_DIFFICULTIES.map((d) => buildSlots(d).length);
    for (const c of counts) expect(c % 2).toBe(0);
    expect(counts[0]).toBeLessThan(counts[1]);
    expect(counts[1]).toBeLessThan(counts[2]);
  });
});

describe("mahjong generation", () => {
  it("全難易度で生成でき、種類ごとの枚数が偶数", () => {
    for (const d of MJ_DIFFICULTIES) {
      for (let s = 0; s < 20; s++) {
        const g = generateGameRetry(d, rng(s * 7 + 1));
        expect(g.tiles.length).toBe(buildSlots(d).length);
        const counts = new Map<number, number>();
        for (const t of g.tiles) counts.set(t.kind, (counts.get(t.kind) ?? 0) + 1);
        for (const c of counts.values()) expect(c % 2).toBe(0);
        for (const t of g.tiles) {
          expect(t.kind).toBeGreaterThanOrEqual(0);
          expect(t.kind).toBeLessThan(MJ_KIND_COUNT);
        }
      }
    }
  });

  it("解法順に消すと必ず全消しできる（解可能性の保証）", () => {
    for (const d of MJ_DIFFICULTIES) {
      for (let s = 0; s < 20; s++) {
        const g = generateGameRetry(d, rng(s * 13 + 5));
        const removed = new Set<number>();
        const byId = new Map(g.tiles.map((t) => [t.id, t]));
        for (const [a, b] of g.solution) {
          const free = freeTileIds(g.tiles, removed);
          expect(free.has(a)).toBe(true);
          expect(free.has(b)).toBe(true);
          expect(byId.get(a)!.kind).toBe(byId.get(b)!.kind);
          removed.add(a);
          removed.add(b);
        }
        expect(removed.size).toBe(g.tiles.length);
        expect(isStuck(g.tiles, removed)).toBe(false);
      }
    }
  });
});

describe("mahjong free rule", () => {
  const tiles: MjTile[] = [
    { id: 0, x: 0, y: 0, z: 0, kind: 0 },
    { id: 1, x: 1, y: 0, z: 0, kind: 0 },
    { id: 2, x: 2, y: 0, z: 0, kind: 1 },
    { id: 3, x: 1, y: 0, z: 1, kind: 1 }, // id1 の上に乗っている
  ];
  it("両側を挟まれた牌と、上に乗られた牌はフリーでない", () => {
    const free = freeTileIds(tiles, new Set());
    expect(free.has(0)).toBe(true);  // 左端
    expect(free.has(1)).toBe(false); // 上に牌がある
    expect(free.has(2)).toBe(true);  // 右端
    expect(free.has(3)).toBe(true);  // 最上段で片側が空き
  });
  it("ペア検出とヒント", () => {
    // フリーは 0,2,3。kind0 は 0 のみ、kind1 は 2,3 → ペアは [2,3]
    const pairs = availablePairs(tiles, new Set());
    expect(pairs).toEqual([[2, 3]]);
    expect(findHint(tiles, new Set())).toEqual([2, 3]);
  });
  it("消せるペアがなければ手詰まり", () => {
    const stuckTiles: MjTile[] = [
      { id: 0, x: 0, y: 0, z: 0, kind: 0 },
      { id: 1, x: 2, y: 0, z: 0, kind: 1 },
    ];
    expect(isStuck(stuckTiles, new Set())).toBe(true);
    expect(findHint(stuckTiles, new Set())).toBeNull();
  });
});
