// タングラム ロジックテスト
import { describe, it, expect } from "vitest";
import {
  TG_PIECES, TG_DIFFICULTIES, TG_TRAY, pieceById, transformVerts,
  polygonArea, polygonsEqual, convexIntersectionArea, findSnap, isSnapped,
} from "../src/games/tangram.js";
import type { Pt } from "../src/games/tangram.js";

function sideLengths(verts: Pt[]): number[] {
  const lens: number[] = [];
  for (let i = 0; i < verts.length; i++) {
    const [x1, y1] = verts[i];
    const [x2, y2] = verts[(i + 1) % verts.length];
    lens.push(Math.hypot(x2 - x1, y2 - y1));
  }
  return lens.sort((a, b) => a - b);
}

describe("ピース形状", () => {
  it("7ピースあり、面積は 大4・中2・小1・正方形2・平行四辺形2、合計16", () => {
    expect(TG_PIECES).toHaveLength(7);
    const areas: Record<string, number> = {};
    for (const p of TG_PIECES) {
      areas[p.id] = Math.abs(polygonArea(p.verts));
    }
    expect(areas.large1).toBeCloseTo(4, 6);
    expect(areas.large2).toBeCloseTo(4, 6);
    expect(areas.medium).toBeCloseTo(2, 6);
    expect(areas.small1).toBeCloseTo(1, 6);
    expect(areas.small2).toBeCloseTo(1, 6);
    expect(areas.square).toBeCloseTo(2, 6);
    expect(areas.para).toBeCloseTo(2, 6);
    const total = Object.values(areas).reduce((a, b) => a + b, 0);
    expect(total).toBeCloseTo(16, 6);
  });
  it("変換しても面積と辺長は変わらない", () => {
    for (const p of TG_PIECES) {
      const moved = transformVerts(p, { cx: 3.3, cy: -1.2, rot: 135, flip: true });
      expect(Math.abs(polygonArea(moved))).toBeCloseTo(Math.abs(polygonArea(p.verts)), 6);
      const a = sideLengths(p.verts);
      const b = sideLengths(moved);
      a.forEach((len, i) => expect(b[i]).toBeCloseTo(len, 6));
    }
  });
});

describe("解配置データの整合", () => {
  it("各パズルで解ポリゴンはピースと合同", () => {
    for (const diff of TG_DIFFICULTIES) {
      for (const puzzle of diff.puzzles) {
        for (const piece of TG_PIECES) {
          const sol = puzzle.solutions[piece.id];
          expect(sol, `${diff.id}/${puzzle.name}/${piece.id}`).toBeDefined();
          expect(Math.abs(polygonArea(sol))).toBeCloseTo(
            Math.abs(polygonArea(piece.verts)), 6
          );
          const a = sideLengths(piece.verts);
          const b = sideLengths(sol);
          a.forEach((len, i) => expect(b[i]).toBeCloseTo(len, 6));
        }
      }
    }
  });
  it("各パズルで解ポリゴン同士は重ならず、面積合計は16", () => {
    for (const diff of TG_DIFFICULTIES) {
      for (const puzzle of diff.puzzles) {
        const polys = TG_PIECES.map((p) => puzzle.solutions[p.id]);
        let total = 0;
        for (let i = 0; i < polys.length; i++) {
          total += Math.abs(polygonArea(polys[i]));
          for (let j = i + 1; j < polys.length; j++) {
            const inter = convexIntersectionArea(polys[i], polys[j]);
            expect(inter, `${diff.id}/${puzzle.name} pair ${i}-${j}`).toBeLessThan(1e-6);
          }
        }
        expect(total).toBeCloseTo(16, 6);
      }
    }
  });
});

describe("吸着", () => {
  it("解の重心に置いたピースは回転がずれていても吸着する", () => {
    const puzzle = TG_DIFFICULTIES[0].puzzles[0];
    for (const piece of TG_PIECES) {
      const sol = puzzle.solutions[piece.id];
      const cx = sol.reduce((s, v) => s + v[0], 0) / sol.length;
      const cy = sol.reduce((s, v) => s + v[1], 0) / sol.length;
      const snapped = findSnap(piece, { cx, cy, rot: 45, flip: false }, sol);
      expect(snapped, piece.id).not.toBeNull();
      expect(isSnapped(piece, snapped!, sol)).toBe(true);
    }
  });
  it("遠くにあれば吸着しない", () => {
    const puzzle = TG_DIFFICULTIES[0].puzzles[0];
    const piece = pieceById("large1");
    const sol = puzzle.solutions.large1;
    expect(findSnap(piece, { cx: 20, cy: 20, rot: 0, flip: false }, sol)).toBeNull();
  });
  it("平行四辺形は反転状態でも吸着先を見つけられる", () => {
    const puzzle = TG_DIFFICULTIES[0].puzzles[0];
    const piece = pieceById("para");
    const sol = puzzle.solutions.para;
    const cx = sol.reduce((s, v) => s + v[0], 0) / sol.length;
    const cy = sol.reduce((s, v) => s + v[1], 0) / sol.length;
    const snapped = findSnap(piece, { cx, cy, rot: 0, flip: true }, sol);
    expect(snapped).not.toBeNull();
    expect(isSnapped(piece, snapped!, sol)).toBe(true);
  });
  it("トレイ位置はどの解からも遠い（誤吸着しない）", () => {
    for (const diff of TG_DIFFICULTIES) {
      for (const puzzle of diff.puzzles) {
        for (const piece of TG_PIECES) {
          expect(
            findSnap(piece, TG_TRAY[piece.id], puzzle.solutions[piece.id]),
            `${diff.id}/${puzzle.name}/${piece.id}`
          ).toBeNull();
        }
      }
    }
  });
  it("polygonsEqual は頂点順を問わない", () => {
    const a: Pt[] = [[0, 0], [2, 0], [1, 1]];
    const b: Pt[] = [[1, 1], [0, 0], [2, 0]];
    expect(polygonsEqual(a, b)).toBe(true);
    expect(polygonsEqual(a, [[0, 0], [2, 0], [1, 2]])).toBe(false);
  });
});
