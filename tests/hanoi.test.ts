// ハノイの塔 ロジックテスト
import { describe, it, expect } from "vitest";
import {
  HN_DIFFICULTIES, createGame, topDisk, canMove, move, minMoves, isSolved,
} from "../src/games/hanoi.js";
import type { Pegs } from "../src/games/hanoi.js";

describe("初期状態", () => {
  it("全難易度で最初の棒に大きい順に積まれている", () => {
    for (const d of HN_DIFFICULTIES) {
      const pegs = createGame(d.disks);
      expect(pegs[0]).toHaveLength(d.disks);
      expect(pegs[0][0]).toBe(d.disks); // 一番下が最大
      expect(topDisk(pegs, 0)).toBe(1); // 一番上が最小
      expect(pegs[1]).toEqual([]);
      expect(pegs[2]).toEqual([]);
    }
  });
  it("最短手数は 2^n - 1", () => {
    expect(minMoves(3)).toBe(7);
    expect(minMoves(4)).toBe(15);
    expect(minMoves(5)).toBe(31);
  });
});

describe("移動ルール", () => {
  it("空の棒へは置ける／小さい円盤の上には置けない", () => {
    let pegs = createGame(3);
    expect(canMove(pegs, 0, 1)).toBe(true);
    pegs = move(pegs, 0, 1)!; // 1 を棒1へ
    expect(canMove(pegs, 0, 1)).toBe(false); // 2 を 1 の上には置けない
    expect(move(pegs, 0, 1)).toBeNull();
    expect(canMove(pegs, 0, 2)).toBe(true);
  });
  it("空の棒からは動かせない／同じ棒は不可／元は不変", () => {
    const pegs = createGame(3);
    expect(canMove(pegs, 1, 2)).toBe(false);
    expect(canMove(pegs, 0, 0)).toBe(false);
    const next = move(pegs, 0, 2)!;
    expect(pegs[0]).toHaveLength(3);
    expect(next[2]).toEqual([1]);
    expect(topDisk(next, 0)).toBe(2);
  });
});

describe("解法", () => {
  it("3枚を最短7手で解ける", () => {
    let pegs: Pegs = createGame(3);
    const seq: Array<[number, number]> = [
      [0, 2], [0, 1], [2, 1], [0, 2], [1, 0], [1, 2], [0, 2],
    ];
    for (const [f, t] of seq) {
      const next = move(pegs, f, t);
      expect(next).not.toBeNull();
      pegs = next!;
    }
    expect(isSolved(pegs, 3)).toBe(true);
    expect(pegs[2]).toEqual([3, 2, 1]);
  });
  it("途中状態は未クリア", () => {
    const pegs = move(createGame(3), 0, 2)!;
    expect(isSolved(pegs, 3)).toBe(false);
  });
});
