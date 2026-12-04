// マインスイーパ ロジックテスト
import { describe, it, expect } from "vitest";
import {
  MS_DIFFICULTIES, neighborIndices, generateMines, computeNumbers,
  revealCells, isWin,
} from "../src/games/minesweeper.js";

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("generateMines（初手安全）", () => {
  it("地雷数が正確で、初手セルと周囲には置かれない（各難易度200試行）", () => {
    for (const d of MS_DIFFICULTIES) {
      const rng = mulberry32(d.cols * 31 + d.mines);
      for (let trial = 0; trial < 200; trial++) {
        const total = d.cols * d.rows;
        const safe = Math.floor(rng() * total);
        const mines = generateMines(d.cols, d.rows, d.mines, safe, rng);
        expect(mines.length).toBe(total);
        expect(mines.filter(Boolean).length).toBe(d.mines);
        expect(mines[safe]).toBe(false);
        for (const n of neighborIndices(d.cols, d.rows, safe)) {
          expect(mines[n]).toBe(false);
        }
      }
    }
  });
});

describe("computeNumbers", () => {
  it("既知の配置で正しい数字になる", () => {
    // 3x3、中央と右上が地雷
    const mines = [
      false, false, true,
      false, true, false,
      false, false, false,
    ];
    const nums = computeNumbers(3, 3, mines);
    expect(nums[4]).toBe(-1);
    expect(nums[2]).toBe(-1);
    expect(nums[0]).toBe(1); // 周囲は中央のみ
    expect(nums[1]).toBe(2); // 中央＋右上
    expect(nums[8]).toBe(1);
    expect(nums[6]).toBe(1);
  });
  it("生成盤面では全セルの数字が実際の周囲地雷数と一致（100試行）", () => {
    const rng = mulberry32(5);
    for (let trial = 0; trial < 100; trial++) {
      const mines = generateMines(9, 9, 10, 40, rng);
      const nums = computeNumbers(9, 9, mines);
      for (let i = 0; i < 81; i++) {
        if (mines[i]) { expect(nums[i]).toBe(-1); continue; }
        const expected = neighborIndices(9, 9, i).filter((n) => mines[n]).length;
        expect(nums[i]).toBe(expected);
      }
    }
  });
});

describe("revealCells", () => {
  it("0 のセルを開くとつながる範囲が一括で開く", () => {
    // 5x5、地雷は右下隅の1つだけ
    const mines = new Array<boolean>(25).fill(false);
    mines[24] = true;
    const nums = computeNumbers(5, 5, mines);
    const revealed = new Array<boolean>(25).fill(false);
    const flagged = new Array<boolean>(25).fill(false);
    const next = revealCells(5, 5, mines, nums, revealed, flagged, 0);
    // 地雷以外は全部開く（0 の領域＋隣接数字）
    expect(next.filter(Boolean).length).toBe(24);
    expect(next[24]).toBe(false);
    expect(isWin(mines, next)).toBe(true);
  });
  it("地雷を開くとそのセルだけが開く", () => {
    const mines = [true, false, false, false];
    const nums = computeNumbers(2, 2, mines);
    const next = revealCells(2, 2, mines, nums,
      new Array(4).fill(false), new Array(4).fill(false), 0);
    expect(next).toEqual([true, false, false, false]);
    expect(isWin(mines, next)).toBe(false);
  });
  it("フラグの立つセルは開かない", () => {
    const mines = new Array<boolean>(9).fill(false);
    mines[8] = true;
    const nums = computeNumbers(3, 3, mines);
    const flagged = new Array<boolean>(9).fill(false);
    flagged[0] = true;
    const next = revealCells(3, 3, mines, nums,
      new Array(9).fill(false), flagged, 0);
    expect(next[0]).toBe(false);
  });
  it("開いたセルを再度開いても変わらない", () => {
    const mines = new Array<boolean>(9).fill(false);
    const nums = computeNumbers(3, 3, mines);
    const revealed = new Array<boolean>(9).fill(false);
    revealed[4] = true;
    const next = revealCells(3, 3, mines, nums, revealed,
      new Array(9).fill(false), 4);
    expect(next).toEqual(revealed);
  });
});

describe("難易度", () => {
  it("プリセットは盤面と地雷数が増える3段階", () => {
    expect(MS_DIFFICULTIES.map((d) => [d.cols, d.rows, d.mines])).toEqual([
      [9, 9, 10],
      [16, 16, 40],
      [30, 16, 99],
    ]);
  });
});
