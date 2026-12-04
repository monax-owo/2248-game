// 一筆書き ロジックテスト
import { describe, it, expect } from "vitest";
import {
  OT_DIFFICULTIES, generateGraph, hasEulerTrail, findTrail,
  canTraverse, isStuck, edgeKeyOf,
} from "../src/games/onetouch.js";
import type { OtGraph } from "../src/games/onetouch.js";

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("生成", () => {
  it("全難易度・複数シードでオイラー路を持ち、解経路が全辺を一度ずつ使う", () => {
    for (const d of OT_DIFFICULTIES) {
      for (let seed = 1; seed <= 12; seed++) {
        const g = generateGraph(d.cols, d.rows, d.steps, mulberry32(seed * 31 + d.cols));
        expect(hasEulerTrail(g)).toBe(true);
        const trail = findTrail(g);
        expect(trail).not.toBeNull();
        expect(trail!).toHaveLength(g.edges.length + 1);
        const used = new Set<string>();
        for (let i = 1; i < trail!.length; i++) {
          const k = edgeKeyOf(trail![i - 1], trail![i]);
          expect(used.has(k)).toBe(false); // 同じ辺を2度使わない
          used.add(k);
          expect(g.edges.some(([a, b]) => edgeKeyOf(a, b) === k)).toBe(true);
        }
        expect(used.size).toBe(g.edges.length);
      }
    }
  });
  it("辺の本数が難易度の目安の7割以上ある", () => {
    for (const d of OT_DIFFICULTIES) {
      const g = generateGraph(d.cols, d.rows, d.steps, mulberry32(99));
      expect(g.edges.length).toBeGreaterThanOrEqual(Math.floor(d.steps * 0.7));
      expect(g.nodes.length).toBeGreaterThanOrEqual(3);
    }
  });
  it("頂点座標は 0..1 の範囲", () => {
    const g = generateGraph(4, 4, 15, mulberry32(5));
    for (const n of g.nodes) {
      expect(n.x).toBeGreaterThanOrEqual(0); expect(n.x).toBeLessThanOrEqual(1);
      expect(n.y).toBeGreaterThanOrEqual(0); expect(n.y).toBeLessThanOrEqual(1);
    }
  });
});

describe("移動ルール", () => {
  const g: OtGraph = {
    nodes: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0.5, y: 1 }],
    edges: [[0, 1], [1, 2]],
  };
  it("辺があって未使用なら進める／使用済み・辺なし・自分自身は不可", () => {
    const used = new Set<string>();
    expect(canTraverse(g, used, 0, 1)).toBe(true);
    expect(canTraverse(g, used, 0, 2)).toBe(false);
    expect(canTraverse(g, used, 0, 0)).toBe(false);
    used.add(edgeKeyOf(0, 1));
    expect(canTraverse(g, used, 0, 1)).toBe(false);
    expect(canTraverse(g, used, 1, 2)).toBe(true);
  });
  it("行き止まり判定", () => {
    const used = new Set<string>([edgeKeyOf(0, 1)]);
    // 現在 0: 残る辺は 1-2 だが 0 からは進めない → 行き止まり
    expect(isStuck(g, used, 0)).toBe(true);
    // 現在 1: 1-2 が残っている → 行き止まりでない
    expect(isStuck(g, used, 1)).toBe(false);
    // 全辺使用済みなら行き止まりでない（クリア）
    const all = new Set<string>([edgeKeyOf(0, 1), edgeKeyOf(1, 2)]);
    expect(isStuck(g, all, 2)).toBe(false);
  });
  it("オイラー路が無いグラフは findTrail が null", () => {
    // 奇数次数の頂点が4つあるグラフ（星形）
    const star: OtGraph = {
      nodes: [{ x: 0.5, y: 0.5 }, { x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }],
      edges: [[0, 1], [0, 2], [0, 3], [0, 4]],
    };
    expect(hasEulerTrail(star)).toBe(false);
    expect(findTrail(star)).toBeNull();
  });
});
