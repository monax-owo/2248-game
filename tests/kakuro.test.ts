// カックロ ロジックテスト
import { describe, it, expect } from "vitest";
import {
  KK_DIFFICULTIES, generateKakuro, countSolutions,
  kakuroConflicts, isKakuroSolved, kakuroEmptyCount,
} from "../src/games/kakuro.js";
import type { KakuroPuzzle } from "../src/games/kakuro.js";

function mulberry(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function initialOf(p: KakuroPuzzle): number[][] {
  return p.solution.map((row, r) => row.map((v, c) => (p.given[r][c] ? v : 0)));
}

describe("生成", () => {
  it("各難易度で生成でき、白マス数とヒントが整合する", () => {
    const expectedWhites = [9, 16, 18];
    KK_DIFFICULTIES.forEach((diff, di) => {
      const p = generateKakuro(diff, mulberry(100 + di))!;
      expect(p).not.toBeNull();
      expect(p.size).toBe(diff.size);
      let whites = 0;
      for (let r = 0; r < p.size; r++)
        for (let c = 0; c < p.size; c++) if (p.white[r][c]) whites++;
      expect(whites).toBe(expectedWhites[di]);
      // 解は各ランで重複なし・合計一致
      for (const run of p.runs) {
        const digits = run.cells.map(([r, c]) => p.solution[r][c]);
        expect(new Set(digits).size).toBe(digits.length);
        expect(digits.reduce((a, b) => a + b, 0)).toBe(run.sum);
        for (const d of digits) {
          expect(d).toBeGreaterThanOrEqual(1);
          expect(d).toBeLessThanOrEqual(9);
        }
      }
      // ヒント表がランと対応する
      for (const run of p.runs) {
        const [cr, cc] = run.clueCell;
        if (run.dir === "down") expect(p.downClue[cr][cc]).toBe(run.sum);
        else expect(p.acrossClue[cr][cc]).toBe(run.sum);
      }
    });
  });

  it("一意解である（ソルバで数えて1つだけ）", () => {
    for (const diff of KK_DIFFICULTIES) {
      const p = generateKakuro(diff, mulberry(7))!;
      expect(countSolutions(p.white, p.runs, initialOf(p), 2)).toBe(1);
    }
  });

  it("生成時間は実用範囲（各難易度 3 回生成しても数秒以内）", () => {
    const t0 = Date.now();
    for (const diff of KK_DIFFICULTIES) {
      for (let i = 0; i < 3; i++) {
        expect(generateKakuro(diff, mulberry(i * 31 + 5))).not.toBeNull();
      }
    }
    expect(Date.now() - t0).toBeLessThan(20000);
  });
});

describe("競合とクリア判定", () => {
  it("解をそのまま入れればクリア", () => {
    const p = generateKakuro(KK_DIFFICULTIES[0], mulberry(3))!;
    expect(isKakuroSolved(p, p.solution)).toBe(true);
    expect(kakuroConflicts(p, p.solution).size).toBe(0);
    expect(kakuroEmptyCount(p, p.solution)).toBe(0);
  });

  it("ラン内の重複は競合として検出される", () => {
    const p = generateKakuro(KK_DIFFICULTIES[0], mulberry(3))!;
    const values = initialOf(p);
    const run = p.runs[0];
    const [[r1, c1], [r2, c2]] = run.cells;
    values[r1][c1] = 5;
    values[r2][c2] = 5;
    const bad = kakuroConflicts(p, values);
    expect(bad.has(r1 + "," + c1)).toBe(true);
    expect(bad.has(r2 + "," + c2)).toBe(true);
    expect(isKakuroSolved(p, values)).toBe(false);
  });

  it("合計オーバーは競合、未入力はクリアでない", () => {
    const p = generateKakuro(KK_DIFFICULTIES[0], mulberry(4))!;
    const values = initialOf(p);
    expect(isKakuroSolved(p, values)).toBe(false);
    // 2マスのランに 9+9 → 合計オーバー（重複でもある）
    const run2 = p.runs.find((r) => r.cells.length === 2);
    if (run2) {
      const [[r1, c1], [r2, c2]] = run2.cells;
      if (!p.given[r1][c1] && !p.given[r2][c2]) {
        values[r1][c1] = 9;
        values[r2][c2] = 8;
        // 17 がヒント以下なら別の値で超えさせる
        if (run2.sum >= 17) { values[r1][c1] = 9; values[r2][c2] = 9; }
        expect(kakuroConflicts(p, values).size).toBeGreaterThan(0);
      }
    }
  });
});
