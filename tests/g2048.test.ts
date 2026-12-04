// 2048 ロジックテスト
import { describe, it, expect } from "vitest";
import {
  G2048_DIFFICULTIES, moveLine, move, spawn, initialBoard, canMove, maxTile,
} from "../src/games/g2048.js";

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("moveLine", () => {
  it("詰めと合体の基本", () => {
    expect(moveLine([0, 0, 0, 0])).toEqual({ line: [0, 0, 0, 0], gained: 0 });
    expect(moveLine([2, 0, 0, 0])).toEqual({ line: [2, 0, 0, 0], gained: 0 });
    expect(moveLine([0, 0, 2, 2])).toEqual({ line: [4, 0, 0, 0], gained: 4 });
    expect(moveLine([2, 2, 2, 2])).toEqual({ line: [4, 4, 0, 0], gained: 8 });
    expect(moveLine([2, 2, 4, 4])).toEqual({ line: [4, 8, 0, 0], gained: 12 });
    expect(moveLine([4, 4, 8, 0])).toEqual({ line: [8, 8, 0, 0], gained: 8 });
  });
  it("合体したタイルは同じ手で再合体しない", () => {
    expect(moveLine([2, 2, 4, 0])).toEqual({ line: [4, 4, 0, 0], gained: 4 });
    expect(moveLine([8, 4, 4, 0])).toEqual({ line: [8, 8, 0, 0], gained: 8 });
    expect(moveLine([2, 4, 2, 2])).toEqual({ line: [2, 4, 4, 0], gained: 4 });
  });
});

describe("move（4方向）", () => {
  const board = [
    2, 0, 2, 4,
    2, 2, 0, 4,
    0, 2, 2, 0,
    4, 0, 0, 4,
  ];
  it("左", () => {
    const r = move(board, 4, "left");
    expect(r.board).toEqual([
      4, 4, 0, 0,
      4, 4, 0, 0,
      4, 0, 0, 0,
      8, 0, 0, 0,
    ]);
    expect(r.gained).toBe(4 + 4 + 4 + 8);
    expect(r.moved).toBe(true);
  });
  it("右は左の鏡像", () => {
    const r = move(board, 4, "right");
    expect(r.board).toEqual([
      0, 0, 4, 4,
      0, 0, 4, 4,
      0, 0, 0, 4,
      0, 0, 0, 8,
    ]);
    expect(r.gained).toBe(20);
  });
  it("上", () => {
    const r = move(board, 4, "up");
    expect(r.board).toEqual([
      4, 4, 4, 8,
      4, 0, 0, 4,
      0, 0, 0, 0,
      0, 0, 0, 0,
    ]);
    expect(r.gained).toBe(4 + 4 + 4 + 8);
  });
  it("下", () => {
    const r = move(board, 4, "down");
    expect(r.board).toEqual([
      0, 0, 0, 0,
      0, 0, 0, 0,
      4, 0, 0, 4,
      4, 4, 4, 8,
    ]);
    expect(r.gained).toBe(20);
  });
  it("動かせない方向は moved=false で盤面不変", () => {
    const packed = [
      2, 4, 8, 16,
      0, 0, 0, 0,
      0, 0, 0, 0,
      0, 0, 0, 0,
    ];
    const r = move(packed, 4, "left");
    expect(r.moved).toBe(false);
    expect(r.board).toEqual(packed);
    expect(board[0]).toBe(2); // 元盤面は不変
  });
});

describe("spawn / initialBoard", () => {
  it("空きにだけ 2 か 4 が1つ増える（500試行）", () => {
    const rng = mulberry32(8);
    for (let t = 0; t < 500; t++) {
      const b = initialBoard(4, rng);
      const before = b.filter((v) => v !== 0).length;
      const after = spawn(b, rng);
      expect(after.filter((v) => v !== 0).length).toBe(before + 1);
      const diff = after.findIndex((v, i) => v !== b[i]);
      expect([2, 4]).toContain(after[diff]);
      expect(b[diff]).toBe(0);
    }
  });
  it("初期盤面はタイル2枚", () => {
    const b = initialBoard(5, mulberry32(9));
    expect(b.length).toBe(25);
    expect(b.filter((v) => v !== 0).length).toBe(2);
  });
  it("満杯の盤面には spawn しても変わらない", () => {
    const full = new Array(16).fill(2);
    expect(spawn(full, mulberry32(1))).toEqual(full);
  });
});

describe("canMove / maxTile", () => {
  it("市松模様の満杯盤面は動けない（ゲームオーバー）", () => {
    const board = [
      2, 4, 2, 4,
      4, 2, 4, 2,
      2, 4, 2, 4,
      4, 2, 4, 2,
    ];
    expect(canMove(board, 4)).toBe(false);
  });
  it("隣接する同値があれば動ける", () => {
    const board = [
      2, 4, 2, 4,
      4, 2, 4, 2,
      2, 4, 2, 4,
      4, 2, 4, 4,
    ];
    expect(canMove(board, 4)).toBe(true);
  });
  it("空きがあれば動ける／最大タイル", () => {
    const board = new Array(16).fill(0);
    board[5] = 1024;
    expect(canMove(board, 4)).toBe(true);
    expect(maxTile(board)).toBe(1024);
  });
  it("ランダムプレイでもタイル総和の保存則が崩れない（合体分を除く）", () => {
    const rng = mulberry32(31);
    let b = initialBoard(4, rng);
    const dirs = ["left", "right", "up", "down"] as const;
    for (let step = 0; step < 300; step++) {
      const dir = dirs[Math.floor(rng() * 4)];
      const r = move(b, 4, dir);
      if (!r.moved) continue;
      // 合体しても盤面の合計は変わらない（spawn 前）
      const sumBefore = b.reduce((a, v) => a + v, 0);
      const sumAfter = r.board.reduce((a, v) => a + v, 0);
      expect(sumAfter).toBe(sumBefore);
      b = spawn(r.board, rng);
      if (!canMove(b, 4)) break;
    }
  });
  it("難易度は盤面サイズ3段階（小さいほど難しい）", () => {
    expect(G2048_DIFFICULTIES.map((d) => d.size)).toEqual([6, 5, 4]);
  });
});
