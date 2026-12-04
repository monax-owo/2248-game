// フラッドイット ロジックテスト
import { describe, it, expect } from "vitest";
import {
  FI_DIFFICULTIES, FI_SYMBOLS,
  floodRegion, applyColor, isComplete, adjacentColors, greedySolve, generate,
} from "../src/games/floodit.js";

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("floodRegion / applyColor", () => {
  // 3×3: 左上の 0 領域は (0,0)(1,0)(0,1) の3セル
  const board = [
    0, 0, 1,
    0, 1, 1,
    2, 2, 1,
  ];
  it("左上領域を正しく求める", () => {
    const region = floodRegion(board, 3);
    expect([...region].sort((a, b) => a - b)).toEqual([0, 1, 3]);
  });
  it("色を変えると隣接同色を取り込んで領域が広がる", () => {
    const next = applyColor(board, 3, 1);
    expect(next[0]).toBe(1);
    // 1 に変えたことで右側・下側の 1 とつながり領域は 7 セルになる
    expect(floodRegion(next, 3).size).toBe(7);
    // 元の盤面は不変
    expect(board[0]).toBe(0);
  });
  it("現在の領域色と同じ色では変化しない", () => {
    expect(applyColor(board, 3, 0)).toEqual(board);
  });
  it("隣接色は領域の周囲の色だけ", () => {
    expect([...adjacentColors(board, 3)].sort()).toEqual([1, 2]);
  });
});

describe("isComplete / generate", () => {
  it("全面同色でクリア判定", () => {
    expect(isComplete([2, 2, 2, 2])).toBe(true);
    expect(isComplete([2, 2, 1, 2])).toBe(false);
  });
  it("生成盤面はサイズと色数の範囲内", () => {
    const rng = mulberry32(42);
    const b = generate(10, 5, rng);
    expect(b.length).toBe(100);
    expect(b.every((c) => c >= 0 && c < 5)).toBe(true);
  });
  it("記号は6色分ある", () => {
    expect(FI_SYMBOLS.length).toBe(6);
    expect(new Set(FI_SYMBOLS).size).toBe(6);
  });
});

describe("greedySolve（難易度の手数上限の検証）", () => {
  it("各難易度で制限手数内に解ける（100試行）", () => {
    for (const d of FI_DIFFICULTIES) {
      const rng = mulberry32(d.size * 77 + d.colors);
      for (let trial = 0; trial < 100; trial++) {
        const board = generate(d.size, d.colors, rng);
        const moves = greedySolve(board, d.size, d.colors);
        expect(moves).not.toBeNull();
        expect(moves!.length).toBeLessThanOrEqual(d.maxMoves);
        // 手順を適用すれば実際にクリアできる
        let cur = board;
        for (const c of moves!) cur = applyColor(cur, d.size, c);
        expect(isComplete(cur)).toBe(true);
      }
    }
  });
  it("難易度プリセットは3段階でサイズ・色数・手数が増える", () => {
    expect(FI_DIFFICULTIES.map((d) => [d.size, d.colors, d.maxMoves])).toEqual([
      [8, 4, 20],
      [10, 5, 26],
      [12, 6, 32],
    ]);
  });
});
