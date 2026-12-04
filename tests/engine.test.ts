// 2248 純粋ロジックの等価性・性質テスト
// 対象: resultExpFor / weightedExp / canExtend / hasAnyMove / commitChain / newGame
// engine は state/settings のモジュール状態を読むため、各テストで状態を初期化する。
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { settings, state } from "../src/state.js";
import type { Settings } from "../src/state.js";
import {
  resultExpFor, weightedExp, canExtend, hasAnyMove,
  commitChain, newGame, chainSum, valueOf, expOfValue,
} from "../src/engine.js";

/* 決定的 RNG（mulberry32） */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DEFAULTS: Settings = {
  theme: "pastel", cols: 5, rows: 6, diagonal: true, doubleStep: true,
  initMax: 16, spawnMin: 2, spawnMax: 16, target: 2048, undoLimit: 3,
  pattern: true, neonTube: true, neonNumGlow: true, neonLed: true,
  neonCorner: false, neonPulse: true, animation: true, sound: false,
};

function resetState(): void {
  Object.assign(settings, DEFAULTS);
  state.grid = [];
  state.score = 0;
  state.best = 0;
  state.moves = 0;
  state.undoLeft = settings.undoLimit;
  state.history = [];
  state.chain = [];
  state.won = false;
  state.over = false;
}

function setGrid(exps: number[][]): void {
  state.grid = exps.map((row) => row.slice());
  settings.rows = exps.length;
  settings.cols = exps[0].length;
}

beforeEach(resetState);
afterEach(() => { vi.restoreAllMocks(); });

describe("resultExpFor", () => {
  it("既知の合計に対する結果指数", () => {
    expect(resultExpFor(2)).toBe(1);
    expect(resultExpFor(3)).toBe(2);
    expect(resultExpFor(4)).toBe(2);
    expect(resultExpFor(5)).toBe(3);
    expect(resultExpFor(6)).toBe(3);
    expect(resultExpFor(12)).toBe(4);
    expect(resultExpFor(16)).toBe(4);
    expect(resultExpFor(17)).toBe(5);
    expect(resultExpFor(2048)).toBe(11);
    expect(resultExpFor(2049)).toBe(12);
  });
  it("性質: 2^(e-1) < sum <= 2^e を満たす最小の e（下限1）", () => {
    for (let sum = 2; sum <= 100000; sum++) {
      const e = resultExpFor(sum);
      expect(e).toBeGreaterThanOrEqual(1);
      expect(Math.pow(2, e)).toBeGreaterThanOrEqual(sum);
      if (e > 1) expect(Math.pow(2, e - 1)).toBeLessThan(sum);
    }
  });
});

describe("weightedExp", () => {
  it("範囲内の値だけを返し、小さい指数ほど多い（重み (max-e+1)^2）", () => {
    vi.spyOn(Math, "random").mockImplementation(mulberry32(42));
    const counts = new Map<number, number>();
    const N = 20000;
    for (let i = 0; i < N; i++) {
      const e = weightedExp(1, 4);
      expect(e).toBeGreaterThanOrEqual(1);
      expect(e).toBeLessThanOrEqual(4);
      counts.set(e, (counts.get(e) ?? 0) + 1);
    }
    // 重み 16:9:4:1 → 頻度は単調減少のはず
    expect(counts.get(1)!).toBeGreaterThan(counts.get(2)!);
    expect(counts.get(2)!).toBeGreaterThan(counts.get(3)!);
    expect(counts.get(3)!).toBeGreaterThan(counts.get(4)!);
    // 理論比率 16/30 ≈ 0.533 の近傍
    expect(counts.get(1)! / N).toBeGreaterThan(0.48);
    expect(counts.get(1)! / N).toBeLessThan(0.59);
  });
  it("min == max のときはその値を返す", () => {
    for (let i = 0; i < 100; i++) expect(weightedExp(3, 3)).toBe(3);
  });
  it("ランダム試行でも範囲を外れない", () => {
    for (let i = 0; i < 2000; i++) {
      const e = weightedExp(2, 5);
      expect(e).toBeGreaterThanOrEqual(2);
      expect(e).toBeLessThanOrEqual(5);
    }
  });
});

describe("canExtend", () => {
  beforeEach(() => {
    setGrid([
      [1, 1, 2],
      [2, 1, 3],
      [3, 3, 1],
    ]);
  });
  it("空チェーンは常に可", () => {
    expect(canExtend([], 0, 0)).toBe(true);
  });
  it("最初の2つは同数必須", () => {
    expect(canExtend([{ r: 0, c: 0 }], 0, 1)).toBe(true);  // 1 → 1
    expect(canExtend([{ r: 0, c: 0 }], 1, 0)).toBe(false); // 1 → 2 は不可
  });
  it("3つ目以降は同数か2倍ステップ（doubleStep on）", () => {
    const chain = [{ r: 0, c: 0 }, { r: 0, c: 1 }]; // 1,1
    expect(canExtend(chain, 1, 1)).toBe(true);  // 同数 1
    expect(canExtend(chain, 0, 2)).toBe(true);  // 2倍の 2
    expect(canExtend(chain, 1, 2)).toBe(false); // 3 は不可
  });
  it("doubleStep off では2倍へ進めない", () => {
    settings.doubleStep = false;
    const chain = [{ r: 0, c: 0 }, { r: 0, c: 1 }];
    expect(canExtend(chain, 0, 2)).toBe(false);
    expect(canExtend(chain, 1, 1)).toBe(true);
  });
  it("斜めは diagonal 設定に従う", () => {
    const chain = [{ r: 0, c: 0 }, { r: 0, c: 1 }]; // 最後尾 (0,1)=1
    settings.diagonal = true;
    expect(canExtend(chain, 1, 0)).toBe(true); // 斜め下の 2（2倍ステップ）
    expect(canExtend(chain, 1, 1)).toBe(true); // 真下の同数 1
    settings.diagonal = false;
    expect(canExtend(chain, 1, 0)).toBe(false); // 斜めは不可
    expect(canExtend(chain, 1, 1)).toBe(true);   // 真下は可
    expect(canExtend(chain, 0, 2)).toBe(true);   // 直線は可（2倍ステップ）
  });
  it("隣接していないセルには進めない", () => {
    expect(canExtend([{ r: 0, c: 0 }], 2, 2)).toBe(false);
    expect(canExtend([{ r: 0, c: 0 }], 0, 2)).toBe(false);
  });
});

describe("hasAnyMove", () => {
  it("隣接する同数があれば true", () => {
    setGrid([
      [1, 2, 3],
      [4, 5, 5],
      [6, 7, 8],
    ]);
    expect(hasAnyMove()).toBe(true);
  });
  it("全て異なれば false", () => {
    setGrid([
      [1, 2, 3],
      [4, 5, 6],
      [7, 8, 9],
    ]);
    expect(hasAnyMove()).toBe(false);
  });
  it("斜めだけの同数ペアは diagonal 設定に従う", () => {
    setGrid([
      [1, 2],
      [3, 1],
    ]);
    settings.diagonal = false;
    expect(hasAnyMove()).toBe(false);
    settings.diagonal = true;
    expect(hasAnyMove()).toBe(true);
  });
});

describe("commitChain", () => {
  it("チェーンを合体させ、スコア・手数・履歴が更新される", () => {
    setGrid([
      [1, 2, 3],
      [1, 3, 2],
      [1, 2, 3],
      [2, 3, 1],
    ]);
    state.chain = [{ r: 0, c: 0 }, { r: 1, c: 0 }, { r: 2, c: 0 }]; // 2+2+2=6 → 8
    const sum = chainSum(state.chain);
    expect(sum).toBe(6);
    commitChain();
    expect(state.score).toBe(valueOf(resultExpFor(6))); // 8
    expect(state.moves).toBe(1);
    expect(state.history.length).toBe(1);
    expect(state.grid[2][0]).toBe(resultExpFor(6)); // 合体先はチェーン末尾
    // 重力＋補充で空き (0) は残らない
    for (const row of state.grid) for (const e of row) expect(e).toBeGreaterThan(0);
    expect(state.chain).toEqual([]);
  });
  it("長さ1のチェーンは何もしない", () => {
    setGrid([[1, 2], [3, 4]]);
    state.chain = [{ r: 0, c: 0 }];
    commitChain();
    expect(state.score).toBe(0);
    expect(state.moves).toBe(0);
    expect(state.history.length).toBe(0);
    expect(state.chain).toEqual([]);
  });
  it("ランダム盤面×ランダムチェーンでも不変条件が保たれる（200試行）", () => {
    vi.spyOn(Math, "random").mockImplementation(mulberry32(7));
    for (let trial = 0; trial < 200; trial++) {
      resetState();
      settings.cols = 4; settings.rows = 5;
      settings.target = 0; // 勝利オーバーレイで早期 return しない
      const grid: number[][] = [];
      for (let r = 0; r < 5; r++) {
        const row: number[] = [];
        for (let c = 0; c < 4; c++) row.push(1 + Math.floor(Math.random() * 3));
        grid.push(row);
      }
      setGrid(grid);
      // canExtend で辿れるランダムウォークでチェーンを作る
      const chain = [{ r: Math.floor(Math.random() * 5), c: Math.floor(Math.random() * 4) }];
      for (let step = 0; step < 10; step++) {
        const last = chain[chain.length - 1];
        const cand: { r: number; c: number }[] = [];
        for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
          const nr = last.r + dr, nc = last.c + dc;
          if (nr < 0 || nc < 0 || nr >= 5 || nc >= 4) continue;
          if (chain.some((p) => p.r === nr && p.c === nc)) continue;
          if (canExtend(chain, nr, nc)) cand.push({ r: nr, c: nc });
        }
        if (!cand.length) break;
        chain.push(cand[Math.floor(Math.random() * cand.length)]);
      }
      if (chain.length < 2) continue;
      state.chain = chain.slice();
      const sum = chainSum(state.chain);
      const scoreBefore = state.score;
      commitChain();
      expect(state.score).toBe(scoreBefore + valueOf(resultExpFor(sum)));
      expect(state.moves).toBe(1);
      for (const row of state.grid) for (const e of row) expect(e).toBeGreaterThan(0);
    }
  });
});

describe("newGame", () => {
  it("盤面サイズ・初期値範囲・状態リセット", () => {
    vi.spyOn(Math, "random").mockImplementation(mulberry32(123));
    state.score = 999; state.moves = 9; state.history = [{ grid: [], score: 1 }];
    newGame();
    expect(state.grid.length).toBe(settings.rows);
    for (const row of state.grid) {
      expect(row.length).toBe(settings.cols);
      for (const e of row) {
        expect(e).toBeGreaterThanOrEqual(expOfValue(settings.spawnMin));
        expect(e).toBeLessThanOrEqual(expOfValue(settings.initMax));
      }
    }
    expect(state.score).toBe(0);
    expect(state.moves).toBe(0);
    expect(state.history).toEqual([]);
    expect(state.undoLeft).toBe(settings.undoLimit);
    expect(state.won).toBe(false);
    expect(state.over).toBe(false);
  });
  it("盤面サイズ設定に従う", () => {
    settings.cols = 4; settings.rows = 8;
    newGame();
    expect(state.grid.length).toBe(8);
    expect(state.grid[0].length).toBe(4);
  });
});
