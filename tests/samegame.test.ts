// セイムゲーム ロジックテスト
import { describe, it, expect } from "vitest";
import {
  SG_DIFFICULTIES, CLEAR_BONUS,
  groupAt, pointsFor, collapse, removeGroup, hasMoves, remainingCount, isCleared, generate,
} from "../src/games/samegame.js";
import type { SgCell } from "../src/games/samegame.js";

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("groupAt / pointsFor", () => {
  // 3×3
  const board: SgCell[] = [
    0, 0, 1,
    0, 1, 1,
    2, 0, 1,
  ];
  it("同色の塊を正しく求める", () => {
    expect([...groupAt(board, 3, 3, 0)].sort((a, b) => a - b)).toEqual([0, 1, 3]);
    expect([...groupAt(board, 3, 3, 2)].sort((a, b) => a - b)).toEqual([2, 4, 5, 8]);
  });
  it("単独セルは1個、空セルは0個", () => {
    expect(groupAt(board, 3, 3, 6).size).toBe(1);
    const withNull: SgCell[] = [null, 0, 0];
    expect(groupAt(withNull, 3, 1, 0).size).toBe(0);
  });
  it("得点は n*(n-1)", () => {
    expect(pointsFor(2)).toBe(2);
    expect(pointsFor(3)).toBe(6);
    expect(pointsFor(5)).toBe(20);
    expect(pointsFor(10)).toBe(90);
    expect(pointsFor(1)).toBe(0);
  });
});

describe("removeGroup / collapse", () => {
  it("消去後に落下する", () => {
    // 2列×3行: 左列の 0 の塊（上2つ）を消すと残りが落ちる
    const board: SgCell[] = [
      0, 1,
      0, 1,
      1, 1,
    ];
    const r = removeGroup(board, 2, 3, 0);
    expect(r.removed).toBe(2);
    expect(r.points).toBe(2);
    expect(r.board).toEqual([
      null, 1,
      null, 1,
      1, 1,
    ]);
    expect(board[0]).toBe(0); // 元は不変
  });
  it("列が空になると左に詰まる", () => {
    // 3列×2行: 中列を消すと右列が左へ寄る
    const board: SgCell[] = [
      0, 1, 2,
      0, 1, 2,
    ];
    const r = removeGroup(board, 3, 2, 1);
    expect(r.removed).toBe(2);
    expect(r.board).toEqual([
      0, 2, null,
      0, 2, null,
    ]);
  });
  it("1個だけの塊は消せない", () => {
    const board: SgCell[] = [0, 1, 2, 1];
    const r = removeGroup(board, 4, 1, 0);
    expect(r.removed).toBe(0);
    expect(r.board).toEqual(board);
  });
  it("collapse は空盤面・満盤面でも壊れない", () => {
    const empty: SgCell[] = new Array(6).fill(null);
    expect(collapse(empty, 3, 2)).toEqual(empty);
    const full: SgCell[] = [0, 1, 2, 0, 1, 2];
    expect(collapse(full, 3, 2)).toEqual(full);
  });
});

describe("hasMoves / isCleared / generate", () => {
  it("隣接ペアがなければ手詰まり", () => {
    const board: SgCell[] = [
      0, 1, 0,
      1, 0, 1,
      0, 1, 0,
    ];
    expect(hasMoves(board, 3, 3)).toBe(false);
    expect(isCleared(board)).toBe(false);
    expect(remainingCount(board)).toBe(9);
  });
  it("空盤面はクリア", () => {
    expect(isCleared([null, null])).toBe(true);
    expect(hasMoves([null, null], 2, 1)).toBe(false);
  });
  it("生成盤面には必ず消せる塊がある（各難易度100試行）", () => {
    for (const d of SG_DIFFICULTIES) {
      const rng = mulberry32(d.width * 31 + d.colors);
      for (let t = 0; t < 100; t++) {
        const b = generate(d.width, d.height, d.colors, rng);
        expect(b.length).toBe(d.width * d.height);
        expect(hasMoves(b, d.width, d.height)).toBe(true);
      }
    }
  });
  it("ランダムプレイでも不変条件が保たれる（落下・左詰め・個数）", () => {
    const rng = mulberry32(7);
    const d = SG_DIFFICULTIES[1];
    let board = generate(d.width, d.height, d.colors, rng);
    let expected = remainingCount(board);
    for (let step = 0; step < 200 && hasMoves(board, d.width, d.height); step++) {
      // 消せるセルを1つ探して消す
      let target = -1;
      for (let i = 0; i < board.length; i++) {
        if (groupAt(board, d.width, d.height, i).size >= 2) { target = i; break; }
      }
      if (target < 0) break;
      const r = removeGroup(board, d.width, d.height, target);
      expected -= r.removed;
      board = r.board;
      expect(remainingCount(board)).toBe(expected);
      // 各列は下詰め（null が非 null の下に来ない）
      for (let x = 0; x < d.width; x++) {
        let seenNull = false;
        for (let y = d.height - 1; y >= 0; y--) {
          const v = board[y * d.width + x];
          if (v == null) seenNull = true;
          else expect(seenNull).toBe(false);
        }
      }
    }
  });
  it("難易度プリセットは3段階", () => {
    expect(SG_DIFFICULTIES.map((d) => [d.width, d.height, d.colors])).toEqual([
      [10, 8, 3],
      [12, 9, 4],
      [15, 10, 5],
    ]);
    expect(CLEAR_BONUS).toBeGreaterThan(0);
  });
});
