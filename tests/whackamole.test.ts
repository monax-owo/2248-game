// モグラたたき ロジックテスト
import { describe, it, expect } from "vitest";
import {
  WM_DIFFICULTIES, HIT_POINTS, nextSpawnDelay, pickHole,
} from "../src/games/whackamole.js";

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("難易度プリセット", () => {
  it("3段階で時間は短く、出現は速く、穴は増える", () => {
    expect(WM_DIFFICULTIES.map((d) => [d.holes, d.durationSec])).toEqual([
      [9, 45],
      [12, 40],
      [16, 30],
    ]);
    for (let i = 1; i < WM_DIFFICULTIES.length; i++) {
      expect(WM_DIFFICULTIES[i].upMs).toBeLessThan(WM_DIFFICULTIES[i - 1].upMs);
      expect(WM_DIFFICULTIES[i].spawnMaxMs).toBeLessThan(WM_DIFFICULTIES[i - 1].spawnMaxMs);
    }
    expect(HIT_POINTS).toBeGreaterThan(0);
  });
});

describe("nextSpawnDelay", () => {
  it("常に [min, max] の範囲内（1000試行）", () => {
    const rng = mulberry32(3);
    for (const d of WM_DIFFICULTIES) {
      for (let t = 0; t < 1000; t++) {
        const v = nextSpawnDelay(d, rng);
        expect(v).toBeGreaterThanOrEqual(d.spawnMinMs);
        expect(v).toBeLessThanOrEqual(d.spawnMaxMs);
      }
    }
  });
});

describe("pickHole", () => {
  it("出ている穴は選ばない（1000試行）", () => {
    const rng = mulberry32(11);
    const active = new Set([0, 3, 5]);
    for (let t = 0; t < 1000; t++) {
      const h = pickHole(active, 9, rng);
      expect(h).toBeGreaterThanOrEqual(0);
      expect(active.has(h)).toBe(false);
    }
  });
  it("空きがなければ -1", () => {
    expect(pickHole(new Set([0, 1, 2]), 3)).toBe(-1);
  });
  it("空きが1つなら必ずそれを選ぶ", () => {
    const rng = mulberry32(1);
    expect(pickHole(new Set([0, 1, 3]), 4, rng)).toBe(2);
  });
});
