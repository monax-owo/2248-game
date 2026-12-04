// ラッシュアワー ロジックテスト
import { describe, it, expect } from "vitest";
import {
  RH_DIFFICULTIES, RH_SIZE, vehicleCells, occupancy, isSolved,
  slideRange, slide, solveBFS, validateLayout, createState,
} from "../src/games/rushhour.js";
import type { RhVehicle } from "../src/games/rushhour.js";

function v(x: number, y: number, len: 2 | 3, dir: "h" | "v", target = false): RhVehicle {
  return { x, y, len, dir, ...(target ? { target: true } : {}) };
}

describe("基本", () => {
  it("車の占有セルとグリッド", () => {
    const cars = [v(1, 2, 2, "h", true), v(3, 0, 3, "v")];
    expect(vehicleCells(cars[0])).toEqual([{ x: 1, y: 2 }, { x: 2, y: 2 }]);
    expect(vehicleCells(cars[1])).toEqual([
      { x: 3, y: 0 }, { x: 3, y: 1 }, { x: 3, y: 2 },
    ]);
    const grid = occupancy(cars);
    expect(grid[2][1]).toBe(0);
    expect(grid[0][3]).toBe(1);
    expect(grid[5][5]).toBe(-1);
  });
  it("クリア判定は赤い車が右端に届いたとき", () => {
    expect(isSolved([v(4, 2, 2, "h", true)])).toBe(true);
    expect(isSolved([v(3, 2, 2, "h", true)])).toBe(false);
  });
});

describe("スライド", () => {
  it("空きがある範囲でのみ動ける", () => {
    const cars = [v(1, 2, 2, "h", true), v(3, 2, 2, "v")];
    // target の右は (3,2) が塞ぐので max=1、左は端まで
    expect(slideRange(cars, 0)).toEqual({ min: 0, max: 1 });
    const moved = slide(cars, 0, 0)!;
    expect(moved[0].x).toBe(0);
    expect(slide(cars, 0, 2)).toBeNull(); // 塞がれている
    expect(slide(cars, 0, 1)).toBeNull(); // 動いていない
    expect(cars[0].x).toBe(1); // 元は不変
  });
  it("縦車は列方向にだけ動く", () => {
    const cars = [v(2, 0, 3, "v"), v(0, 2, 2, "h", true)];
    expect(slideRange(cars, 0)).toEqual({ min: 0, max: 3 });
    const moved = slide(cars, 0, 3)!;
    expect(moved[0]).toMatchObject({ x: 2, y: 3 });
  });
});

describe("内蔵レイアウトの検証", () => {
  it("全レイアウトが妥当で、BFS の最短手数が記録どおり", () => {
    for (const diff of RH_DIFFICULTIES) {
      expect(diff.layouts.length).toBeGreaterThanOrEqual(3);
      for (const layout of diff.layouts) {
        expect(validateLayout(layout), layout.name).toBe(true);
        const optimal = solveBFS(layout.vehicles);
        expect(optimal, `${diff.id}/${layout.name}`).toBe(layout.optimal);
      }
    }
  }, 120000);
  it("難易度ごとに最短手数の帯が上がる", () => {
    const bands = RH_DIFFICULTIES.map((d) => ({
      min: Math.min(...d.layouts.map((l) => l.optimal)),
      max: Math.max(...d.layouts.map((l) => l.optimal)),
    }));
    expect(bands[0].max).toBeLessThanOrEqual(8);
    expect(bands[1].min).toBeGreaterThanOrEqual(9);
    expect(bands[1].max).toBeLessThanOrEqual(16);
    expect(bands[2].min).toBeGreaterThanOrEqual(17);
  });
  it("解けない配置では BFS が null を返す（状態上限）", () => {
    // 出口行を横3台で完全に塞いだ配置（縦車が動けず詰み）
    const cars: RhVehicle[] = [
      v(0, 2, 2, "h", true),
      v(2, 0, 3, "v"), v(3, 0, 3, "v"), v(4, 0, 3, "v"),
      v(2, 3, 3, "v"), v(3, 3, 3, "v"), v(4, 3, 3, "v"),
      v(0, 0, 2, "h"), v(0, 5, 2, "h"),
    ];
    expect(solveBFS(cars, 20000)).toBeNull();
  });
  it("createState は手数0でレイアウトをコピーする", () => {
    const layout = RH_DIFFICULTIES[0].layouts[0];
    const s = createState(layout);
    expect(s.moves).toBe(0);
    expect(s.vehicles).toEqual(layout.vehicles);
    expect(s.vehicles).not.toBe(layout.vehicles);
    expect(RH_SIZE).toBe(6);
  });
});
