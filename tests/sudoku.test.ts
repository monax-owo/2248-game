// 数独 ロジックテスト
import { describe, it, expect } from "vitest";
import {
  SUDOKU_DIFFICULTIES, emptyGrid, canPlace, solve, countSolutions,
  generateSolution, generatePuzzle, findConflicts, isComplete,
} from "../src/games/sudoku.js";
import type { Grid } from "../src/games/sudoku.js";

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function isValidComplete(g: Grid): boolean {
  const unit = (cells: number[]) => {
    const s = new Set(cells.map((i) => g[i]));
    return s.size === 9 && !s.has(0);
  };
  for (let k = 0; k < 9; k++) {
    if (!unit([...Array(9).keys()].map((c) => k * 9 + c))) return false; // 行
    if (!unit([...Array(9).keys()].map((r) => r * 9 + k))) return false; // 列
    const br = Math.floor(k / 3) * 3, bc = (k % 3) * 3;
    const cells: number[] = [];
    for (let dr = 0; dr < 3; dr++) for (let dc = 0; dc < 3; dc++) cells.push((br + dr) * 9 + bc + dc);
    if (!unit(cells)) return false;
  }
  return true;
}

describe("canPlace / findConflicts", () => {
  it("行・列・ブロックの重複を検出する", () => {
    const g = emptyGrid();
    g[0] = 5;
    expect(canPlace(g, 1, 5)).toBe(false);  // 同じ行
    expect(canPlace(g, 9, 5)).toBe(false);  // 同じ列
    expect(canPlace(g, 10, 5)).toBe(false); // 同じブロック
    expect(canPlace(g, 40, 5)).toBe(true);
    expect(canPlace(g, 0, 5)).toBe(true);   // 自分自身は除外
  });
  it("findConflicts は重複ペアの両方を返す", () => {
    const g = emptyGrid();
    g[0] = 3; g[8] = 3; g[80] = 7;
    const bad = findConflicts(g);
    expect(bad.has(0)).toBe(true);
    expect(bad.has(8)).toBe(true);
    expect(bad.has(80)).toBe(false);
    expect(isComplete(g)).toBe(false);
  });
});

describe("solve / countSolutions", () => {
  it("空盤面を解くと正しい完成盤面になる", () => {
    const solved = solve(emptyGrid(), mulberry32(1));
    expect(solved).not.toBeNull();
    expect(isValidComplete(solved!)).toBe(true);
    expect(isComplete(solved!)).toBe(true);
  });
  it("既知の問題を解く", () => {
    // 古典的な問題（解は一意）
    const puzzle = [
      5, 3, 0, 0, 7, 0, 0, 0, 0,
      6, 0, 0, 1, 9, 5, 0, 0, 0,
      0, 9, 8, 0, 0, 0, 0, 6, 0,
      8, 0, 0, 0, 6, 0, 0, 0, 3,
      4, 0, 0, 8, 0, 3, 0, 0, 1,
      7, 0, 0, 0, 2, 0, 0, 0, 6,
      0, 6, 0, 0, 0, 0, 2, 8, 0,
      0, 0, 0, 4, 1, 9, 0, 0, 5,
      0, 0, 0, 0, 8, 0, 0, 7, 9,
    ];
    expect(countSolutions(puzzle, 2)).toBe(1);
    const solved = solve(puzzle, mulberry32(2))!;
    expect(solved[2]).toBe(4);
    expect(solved[80]).toBe(9);
    expect(isValidComplete(solved)).toBe(true);
    // 元の問題は変更されない
    expect(puzzle[2]).toBe(0);
  });
  it("完成盤面の解数は1、空盤面は limit で打ち切る", () => {
    const full = generateSolution(mulberry32(3));
    expect(countSolutions(full, 2)).toBe(1);
    expect(countSolutions(emptyGrid(), 2)).toBe(2);
  });
  it("矛盾した盤面は解けない", () => {
    const g = emptyGrid();
    g[0] = 1; g[1] = 1;
    expect(solve(g, mulberry32(4))).toBeNull();
  });
});

describe("generatePuzzle（一意解保証）", () => {
  it("各難易度で一意解を持ち、目標個数まで抜ける（試行数限定）", () => {
    const cases = [
      { holes: 30, trials: 5 },
      { holes: 40, trials: 4 },
      { holes: 50, trials: 2 },
    ];
    for (const { holes, trials } of cases) {
      const rng = mulberry32(holes * 13);
      for (let t = 0; t < trials; t++) {
        const { puzzle, solution, givens } = generatePuzzle(holes, rng);
        const empty = puzzle.filter((v) => v === 0).length;
        expect(empty).toBe(holes);
        expect(givens.filter(Boolean).length).toBe(81 - holes);
        // 与えられた数字は解と一致
        for (let i = 0; i < 81; i++) {
          if (puzzle[i] !== 0) expect(puzzle[i]).toBe(solution[i]);
        }
        expect(isValidComplete(solution)).toBe(true);
        // 一意解であること & ソルバの解が生成解と一致すること
        expect(countSolutions(puzzle, 2)).toBe(1);
        expect(solve(puzzle, rng)).toEqual(solution);
      }
    }
  }, 60000);
  it("難易度は空きマス数が増える3段階", () => {
    expect(SUDOKU_DIFFICULTIES.map((d) => d.holes)).toEqual([30, 40, 50]);
  });
});
