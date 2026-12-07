// ライツアウト ロジックテスト
import { describe, it, expect } from "vitest";
import {
  LO_DIFFICULTIES, toggleCell, applyPresses, isSolved, litCount, generate,
  crossPattern, randomPattern, toggleByPattern, applyPatternPresses, solveMin,
} from "../src/games/lightsout.js";
import type { LoPattern } from "../src/games/lightsout.js";

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const off = (n: number) => new Array<boolean>(n * n).fill(false);

/* 総当たりで最小手数を求める（小さい盤面の検証用） */
function bruteForceMin(pattern: LoPattern, state: boolean[]): number | null {
  const n = pattern.length;
  let best: number | null = null;
  for (let mask = 0; mask < (1 << n); mask++) {
    const presses: number[] = [];
    for (let i = 0; i < n; i++) if ((mask >> i) & 1) presses.push(i);
    if (best !== null && presses.length >= best) continue;
    if (isSolved(applyPatternPresses(state, pattern, presses))) best = presses.length;
  }
  return best;
}

describe("toggleCell", () => {
  it("中央は5セル、辺は4セル、隅は3セル反転する", () => {
    expect(litCount(toggleCell(off(3), 3, 4))).toBe(5);
    expect(litCount(toggleCell(off(3), 3, 1))).toBe(4);
    expect(litCount(toggleCell(off(3), 3, 0))).toBe(3);
    expect(litCount(toggleCell(off(3), 3, 8))).toBe(3);
  });
  it("反転する位置が正しい（隅）", () => {
    const s = toggleCell(off(3), 3, 0);
    expect(s[0]).toBe(true);
    expect(s[1]).toBe(true);
    expect(s[3]).toBe(true);
    expect(s[4]).toBe(false);
  });
  it("2回押すと元に戻る／元の配列は変更しない", () => {
    const base = off(4);
    base[5] = true;
    const once = toggleCell(base, 4, 5);
    expect(base[5]).toBe(true);
    expect(base[6]).toBe(false); // 元は不変
    expect(toggleCell(once, 4, 5)).toEqual(base);
  });
  it("押し順は可換（同じ集合なら順序によらず同じ盤面）", () => {
    const a = applyPresses(off(4), 4, [0, 5, 10, 15]);
    const b = applyPresses(off(4), 4, [15, 10, 5, 0]);
    expect(a).toEqual(b);
  });
});

describe("crossPattern / toggleByPattern", () => {
  it("クロスパターンは toggleCell と一致する", () => {
    for (const size of [3, 4, 5]) {
      const pattern = crossPattern(size);
      const rng = mulberry32(size * 31);
      for (let trial = 0; trial < 30; trial++) {
        const state = off(size).map(() => rng() < 0.5);
        const idx = Math.floor(rng() * size * size);
        expect(toggleByPattern(state, pattern, idx)).toEqual(toggleCell(state, size, idx));
      }
    }
  });
});

describe("randomPattern", () => {
  it("各行は自分を含み、連結していて、行同士は重複せず、総セル数はクロスと同数", () => {
    for (const size of [3, 4, 5]) {
      const rng = mulberry32(size * 57);
      const crossTotal = crossPattern(size).reduce((s, row) => s + row.length, 0);
      for (let trial = 0; trial < 30; trial++) {
        const pattern = randomPattern(size, rng);
        expect(pattern.length).toBe(size * size);
        // 総セル数 = クロスと同数
        expect(pattern.reduce((s, row) => s + row.length, 0)).toBe(crossTotal);
        // 行の重複なし
        expect(new Set(pattern.map((row) => row.join(","))).size).toBe(pattern.length);
        for (let i = 0; i < pattern.length; i++) {
          const row = pattern[i];
          expect(row).toContain(i); // 自分を含む
          // 連結性: 行内で BFS して全セルに届く
          const inRow = new Set(row);
          const seen = new Set([i]);
          const queue = [i];
          while (queue.length) {
            const cur = queue.pop()!;
            const x = cur % size, y = Math.floor(cur / size);
            const nbs = [x > 0 ? cur - 1 : -1, x < size - 1 ? cur + 1 : -1,
              y > 0 ? cur - size : -1, y < size - 1 ? cur + size : -1];
            for (const nb of nbs) {
              if (nb >= 0 && inRow.has(nb) && !seen.has(nb)) { seen.add(nb); queue.push(nb); }
            }
          }
          expect(seen.size).toBe(row.length);
        }
        // カバレッジ（そのセルを反転させるマスの数）が大きく偏らない
        const coverage = new Array(size * size).fill(0);
        for (const row of pattern) for (const cell of row) coverage[cell]++;
        expect(Math.max(...coverage) - Math.min(...coverage)).toBeLessThanOrEqual(4);
      }
    }
  });
});

describe("solveMin", () => {
  it("全消灯状態の解は空", () => {
    expect(solveMin(crossPattern(4), off(4))).toEqual([]);
  });
  it("3×3 クロスで総当たりと最小手数が一致する", () => {
    const pattern = crossPattern(3);
    const rng = mulberry32(99);
    for (let trial = 0; trial < 40; trial++) {
      const presses: number[] = [];
      for (let i = 0; i < 9; i++) if (rng() < 0.4) presses.push(i);
      const state = applyPatternPresses(off(3), pattern, presses);
      const sol = solveMin(pattern, state);
      expect(sol).not.toBeNull();
      expect(sol!.length).toBe(bruteForceMin(pattern, state));
      expect(isSolved(applyPatternPresses(state, pattern, sol!))).toBe(true);
    }
  });
  it("解のない状態（4×4 クロス）では null を返す", () => {
    const pattern = crossPattern(4);
    // 総当たりで解なしと分かる状態を探して検証する
    let unsolvable: boolean[] | null = null;
    for (let idx = 0; idx < 16 && !unsolvable; idx++) {
      const state = off(4);
      state[idx] = true;
      if (bruteForceMin(pattern, state) === null) unsolvable = state;
    }
    expect(unsolvable).not.toBeNull();
    expect(solveMin(pattern, unsolvable!)).toBeNull();
  });
  it("ランダムパターンでも解が実際に解けていて総当たりと一致する（3×3）", () => {
    const rng = mulberry32(7);
    for (let trial = 0; trial < 20; trial++) {
      const pattern = randomPattern(3, rng);
      const presses: number[] = [];
      for (let i = 0; i < 9; i++) if (rng() < 0.5) presses.push(i);
      const state = applyPatternPresses(off(3), pattern, presses);
      const sol = solveMin(pattern, state);
      expect(sol).not.toBeNull();
      expect(sol!.length).toBe(bruteForceMin(pattern, state));
    }
  });
});

describe("generate", () => {
  it("必ず解けて、最小手数が難易度の帯に収まる（各難易度×両パターン）", () => {
    for (const d of LO_DIFFICULTIES) {
      for (const pType of ["cross", "random"] as const) {
        const rng = mulberry32(d.size * 101 + (pType === "random" ? 1 : 0));
        for (let trial = 0; trial < 100; trial++) {
          const puzzle = generate(d.size, pType, d.minBand, rng);
          expect(isSolved(puzzle.state)).toBe(false);       // 初期状態は未クリア
          expect(litCount(puzzle.state)).toBeGreaterThanOrEqual(2);
          expect(puzzle.minMoves).toBe(puzzle.solution.length);
          expect(puzzle.minMoves).toBeGreaterThanOrEqual(d.minBand[0]);
          expect(puzzle.minMoves).toBeLessThanOrEqual(d.minBand[1]);
          // 最小解をたどれば解ける
          expect(isSolved(applyPatternPresses(puzzle.state, puzzle.pattern, puzzle.solution))).toBe(true);
          // ソルバーでも同じ最小手数になる
          expect(solveMin(puzzle.pattern, puzzle.state)?.length).toBe(puzzle.minMoves);
          if (pType === "cross") {
            expect(puzzle.pattern).toEqual(crossPattern(d.size));
          }
        }
      }
    }
  });
  it("難易度プリセットはサイズと最小手数の帯が増える3段階", () => {
    expect(LO_DIFFICULTIES.map((d) => [d.size, d.minBand])).toEqual([
      [3, [3, 5]],
      [4, [5, 8]],
      [5, [7, 11]],
    ]);
  });
});
