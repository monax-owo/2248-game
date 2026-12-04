// ペグソリティア ロジックテスト
import { describe, it, expect } from "vitest";
import {
  PS_SIZE, PS_DIFFICULTIES, CENTER, VALID_CELLS,
  isValidCell, legalMoves, isLegalMove, applyMove, countPegs, hasMoves,
  standardBoard, STANDARD_SOLUTION, generate, solve,
} from "../src/games/pegsolitaire.js";

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("盤面定義", () => {
  it("有効マスは33個、四隅は無効", () => {
    expect(VALID_CELLS.length).toBe(33);
    expect(isValidCell(0)).toBe(false); // 左上隅
    expect(isValidCell(6)).toBe(false); // 右上隅
    expect(isValidCell(48)).toBe(false); // 右下隅
    expect(isValidCell(CENTER)).toBe(true);
    expect(PS_SIZE).toBe(7);
  });
  it("標準盤面は中央だけ空きで32個", () => {
    const s = standardBoard();
    expect(countPegs(s)).toBe(32);
    expect(s[CENTER]).toBe(false);
  });
  it("標準盤面の初期手は4通り（中央への跳躍）", () => {
    const moves = legalMoves(standardBoard());
    expect(moves.length).toBe(4);
    expect(moves.every((m) => m.to === CENTER)).toBe(true);
  });
});

describe("applyMove", () => {
  it("跳び越えたペグが消え、ペグ数が1減る／元は不変", () => {
    const s = standardBoard();
    const m = legalMoves(s)[0];
    const next = applyMove(s, m);
    expect(countPegs(next)).toBe(31);
    expect(next[m.from]).toBe(false);
    expect(next[m.over]).toBe(false);
    expect(next[m.to]).toBe(true);
    expect(countPegs(s)).toBe(32);
  });
  it("不正な手は例外", () => {
    const s = standardBoard();
    expect(() => applyMove(s, { from: CENTER, over: CENTER - 1, to: CENTER - 2 })).toThrow();
    expect(isLegalMove(s, { from: 0, over: 1, to: 2 })).toBe(false);
  });
});

describe("標準盤面の検証済み解", () => {
  it("31手で最後の1個が中央に残る", () => {
    let s = standardBoard();
    expect(STANDARD_SOLUTION.length).toBe(31);
    for (const m of STANDARD_SOLUTION) {
      expect(isLegalMove(s, m)).toBe(true);
      s = applyMove(s, m);
    }
    expect(countPegs(s)).toBe(1);
    expect(s[CENTER]).toBe(true);
    expect(hasMoves(s)).toBe(false);
  });
});

describe("generate（逆生成）", () => {
  it("指定ペグ数で生成され、添付の解で1個にできる（各難易度50試行）", () => {
    for (const d of PS_DIFFICULTIES) {
      if (d.pegs == null) continue;
      const rng = mulberry32(d.pegs * 131);
      for (let t = 0; t < 50; t++) {
        const { state, solution } = generate(d.pegs, rng);
        expect(countPegs(state)).toBe(d.pegs);
        expect(hasMoves(state)).toBe(true);
        let s = state;
        for (const m of solution) s = applyMove(s, m);
        expect(countPegs(s)).toBe(1);
      }
    }
  });
  it("ソルバでも独立に解ける（かんたん 20 試行）", () => {
    const rng = mulberry32(99);
    for (let t = 0; t < 20; t++) {
      const { state } = generate(8, rng);
      const sol = solve(state);
      expect(sol).not.toBeNull();
      let s = state;
      for (const m of sol!) s = applyMove(s, m);
      expect(countPegs(s)).toBe(1);
    }
  });
  it("難易度プリセットは3段階", () => {
    expect(PS_DIFFICULTIES.map((d) => d.pegs)).toEqual([8, 16, null]);
  });
});
