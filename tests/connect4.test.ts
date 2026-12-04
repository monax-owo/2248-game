// 四目並べ ロジックテスト
import { describe, it, expect } from "vitest";
import {
  C4_PLAYER, C4_CPU, emptyBoard, landingRow, dropPiece, openColumns,
  findWinner, isFull, chooseCpuColumn, C4_DIFFICULTIES,
} from "../src/games/connect4.js";
import type { C4Cell } from "../src/games/connect4.js";

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function playSeq(cols: number[]): C4Cell[] {
  let b = emptyBoard();
  let p: C4Cell = C4_PLAYER;
  for (const c of cols) {
    const d = dropPiece(b, c, p);
    if (!d) throw new Error("列が満杯");
    b = d.board;
    p = p === C4_PLAYER ? C4_CPU : C4_PLAYER;
  }
  return b;
}

describe("落下", () => {
  it("空の列では最下段（row 0）に着地し、積み上がる", () => {
    const b0 = emptyBoard();
    expect(landingRow(b0, 3)).toBe(0);
    const d1 = dropPiece(b0, 3, C4_PLAYER)!;
    expect(d1.row).toBe(0);
    expect(d1.board[3]).toBe(C4_PLAYER);
    expect(landingRow(d1.board, 3)).toBe(1);
    expect(b0[3]).toBe(0); // 元は不変
  });
  it("満杯の列には落とせない", () => {
    let b = emptyBoard();
    for (let i = 0; i < 6; i++) b = dropPiece(b, 0, i % 2 ? C4_CPU : C4_PLAYER)!.board;
    expect(landingRow(b, 0)).toBe(-1);
    expect(dropPiece(b, 0, C4_PLAYER)).toBeNull();
    expect(openColumns(b)).toEqual([1, 2, 3, 4, 5, 6]);
  });
});

describe("勝利判定", () => {
  it("縦4つで勝ち", () => {
    const b = playSeq([0, 1, 0, 1, 0, 1, 0]);
    const w = findWinner(b);
    expect(w?.player).toBe(C4_PLAYER);
    expect(w?.line).toHaveLength(4);
  });
  it("横4つで勝ち", () => {
    const b = playSeq([0, 6, 1, 6, 2, 6, 3]);
    expect(findWinner(b)?.player).toBe(C4_PLAYER);
  });
  it("右上がり斜めで勝ち", () => {
    // プレイヤー: (0,0),(1,1),(2,2),(3,3) を作る手順
    const b = playSeq([0, 1, 1, 2, 3, 2, 2, 3, 4, 3, 3]);
    expect(findWinner(b)?.player).toBe(C4_PLAYER);
  });
  it("右下がり斜めで勝ち", () => {
    const b = playSeq([6, 5, 5, 4, 3, 4, 4, 3, 2, 3, 3]);
    expect(findWinner(b)?.player).toBe(C4_PLAYER);
  });
  it("3つでは勝ちにならない／空盤面は勝者なし", () => {
    expect(findWinner(emptyBoard())).toBeNull();
    expect(findWinner(playSeq([0, 1, 0, 1, 0]))).toBeNull();
  });
  it("引き分け盤面（勝者なし全面）", () => {
    // 4つ並ばないよう交互に敷き詰めるパターン
    let b = emptyBoard();
    for (let row = 0; row < 6; row++) {
      for (let col = 0; col < 7; col++) {
        b[row * 7 + col] = ((col + (row >= 2 && row < 4 ? 1 : 0)) % 2 === 0 ? C4_PLAYER : C4_CPU) as C4Cell;
      }
    }
    expect(isFull(b)).toBe(true);
    expect(findWinner(b)).toBeNull();
  });
});

describe("CPU", () => {
  it("勝てる手があれば取る", () => {
    // CPU が列0に3つ縦積み、4つ目で勝ち
    let b = emptyBoard();
    for (let i = 0; i < 3; i++) b = dropPiece(b, 0, C4_CPU)!.board;
    b = dropPiece(b, 3, C4_PLAYER)!.board;
    const col = chooseCpuColumn(b, C4_CPU, C4_DIFFICULTIES[1], mulberry32(3));
    expect(col).toBe(0);
  });
  it("相手の勝ちを防ぐ（ふつう以上）", () => {
    // プレイヤーが列5に3つ縦積み → CPU は列5を塞ぐ
    let b = emptyBoard();
    for (let i = 0; i < 3; i++) b = dropPiece(b, 5, C4_PLAYER)!.board;
    b = dropPiece(b, 2, C4_CPU)!.board;
    const col = chooseCpuColumn(b, C4_CPU, C4_DIFFICULTIES[1], mulberry32(5));
    expect(col).toBe(5);
  });
  it("満杯なら null", () => {
    const b = emptyBoard().map(() => C4_PLAYER) as C4Cell[];
    expect(chooseCpuColumn(b, C4_CPU, C4_DIFFICULTIES[2], mulberry32(1))).toBeNull();
  });
});
