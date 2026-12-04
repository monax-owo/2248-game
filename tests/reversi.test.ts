// リバーシ ロジックテスト
import { describe, it, expect } from "vitest";
import {
  EMPTY, BLACK, WHITE, initialBoard, flipsFor, legalMoves, applyMove,
  countDiscs, isGameOver, chooseCpuMove, opponent,
} from "../src/games/reversi.js";
import type { Disc } from "../src/games/reversi.js";

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("初期盤面と合法手", () => {
  it("初期配置は中央4石・黒白2つずつ", () => {
    const b = initialBoard();
    expect(countDiscs(b)).toEqual({ black: 2, white: 2 });
    expect(b[27]).toBe(WHITE); expect(b[28]).toBe(BLACK);
    expect(b[35]).toBe(BLACK); expect(b[36]).toBe(WHITE);
  });
  it("黒の初期合法手は4つ（19, 26, 37, 44）", () => {
    const moves = legalMoves(initialBoard(), BLACK).map((m) => m.idx).sort((a, b) => a - b);
    expect(moves).toEqual([19, 26, 37, 44]);
  });
  it("石のあるマスには置けない", () => {
    expect(flipsFor(initialBoard(), 27, BLACK)).toEqual([]);
  });
});

describe("反転", () => {
  it("初期手 19 は 27 の白を1つ反転する", () => {
    const b = initialBoard();
    const flips = flipsFor(b, 19, BLACK);
    expect(flips).toEqual([27]);
    const next = applyMove(b, { idx: 19, flips }, BLACK);
    expect(next[19]).toBe(BLACK);
    expect(next[27]).toBe(BLACK);
    expect(countDiscs(next)).toEqual({ black: 4, white: 1 });
    expect(b[19]).toBe(EMPTY); // 元盤面は不変
  });
  it("複数方向の同時反転", () => {
    // 横と斜めに白を挟む配置
    const b = new Array<Disc>(64).fill(EMPTY);
    b[9] = BLACK; b[10] = WHITE;            // 斜め方向 (11 に置くと 10 を反転)
    b[12] = WHITE; b[13] = BLACK;            // 横方向 (11 に置くと 12 を反転)
    const flips = flipsFor(b, 11, BLACK).slice().sort((x, y) => x - y);
    expect(flips).toEqual([10, 12]);
  });
});

describe("パスと終局", () => {
  it("片方だけ合法手が無い盤面では終局にならない", () => {
    // 白が隅に1つだけ残り、黒は置けるが白は置けない配置
    const b = new Array<Disc>(64).fill(BLACK);
    b[1] = WHITE;
    b[2] = EMPTY; // 黒は 2 に置いて 1 を反転できる。白は置ける場所が無い
    expect(legalMoves(b, BLACK).length).toBeGreaterThan(0);
    expect(legalMoves(b, WHITE).length).toBe(0);
    expect(isGameOver(b)).toBe(false);
  });
  it("全面埋まれば終局", () => {
    const b = new Array<Disc>(64).fill(BLACK);
    b[0] = WHITE;
    expect(isGameOver(b)).toBe(true);
  });
  it("opponent は反転する", () => {
    expect(opponent(BLACK)).toBe(WHITE);
    expect(opponent(WHITE)).toBe(BLACK);
  });
});

describe("CPU", () => {
  it("どのレベルでも合法手を返す／手が無ければ null", () => {
    const rng = mulberry32(7);
    for (const level of [0, 1, 2] as const) {
      const m = chooseCpuMove(initialBoard(), BLACK, level, rng);
      expect(m).not.toBeNull();
      expect(legalMoves(initialBoard(), BLACK).some((lm) => lm.idx === m!.idx)).toBe(true);
    }
    const full = new Array<Disc>(64).fill(BLACK);
    expect(chooseCpuMove(full, WHITE, 2, rng)).toBeNull();
  });
  it("つよい CPU は取れる隅を取る", () => {
    const b = new Array<Disc>(64).fill(EMPTY);
    b[1] = BLACK; b[2] = WHITE; // 白が 0 に置けば隅＋反転
    const m = chooseCpuMove(b, WHITE, 2, mulberry32(1));
    expect(m!.idx).toBe(0);
  });
  it("ランダム対戦を最後まで進めると終局し石数が 64 以下で確定する", () => {
    const rng = mulberry32(42);
    let board = initialBoard();
    let turn: Disc = BLACK;
    let guard = 0;
    while (!isGameOver(board) && guard++ < 200) {
      const m = chooseCpuMove(board, turn, 0, rng);
      if (m) board = applyMove(board, m, turn);
      turn = opponent(turn);
    }
    expect(isGameOver(board)).toBe(true);
    const { black, white } = countDiscs(board);
    expect(black + white).toBeLessThanOrEqual(64);
    expect(black + white).toBeGreaterThan(4);
  });
});
