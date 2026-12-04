// Circuit ロジックテスト
// 生成（全域木）・クリア判定・難易度の盤面サイズ差分を検証する。
import { describe, it, expect } from "vitest";
import {
  generateNetwork, createPuzzle, evaluate, rotMask, popcount, opp, DIRS,
  CIRCUIT_DIFFICULTIES,
} from "../src/games/circuit.js";

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("rotMask / opp", () => {
  it("4回転で元に戻る、逆回転で戻る", () => {
    for (let m = 0; m < 16; m++) {
      expect(rotMask(m, 4)).toBe(m);
      expect(rotMask(m, 0)).toBe(m);
      for (let r = 0; r < 4; r++) {
        expect(rotMask(rotMask(m, r), 4 - r)).toBe(m);
        expect(popcount(rotMask(m, r))).toBe(popcount(m));
      }
    }
  });
  it("opp は反対方向", () => {
    expect(opp(0)).toBe(2);
    expect(opp(1)).toBe(3);
    expect(opp(2)).toBe(0);
    expect(opp(3)).toBe(1);
  });
});

describe("generateNetwork", () => {
  it("全域木: 辺の数 = セル数-1、相互接続が対称、全セルに端子がある（各サイズ100試行）", () => {
    for (const size of [5, 7, 9]) {
      const rng = mulberry32(size * 1000);
      for (let trial = 0; trial < 100; trial++) {
        const mask = generateNetwork(size, rng);
        const total = size * size;
        expect(mask.length).toBe(total);
        let bitSum = 0;
        for (let i = 0; i < total; i++) {
          expect(popcount(mask[i])).toBeGreaterThanOrEqual(1);
          bitSum += popcount(mask[i]);
          // 接続の対称性: i が d 方向を持つ ⇔ 隣が opp(d) を持つ
          const x = i % size, y = Math.floor(i / size);
          for (let d = 0; d < 4; d++) {
            const nx = x + DIRS[d].dx, ny = y + DIRS[d].dy;
            const has = (mask[i] & DIRS[d].bit) !== 0;
            if (nx < 0 || ny < 0 || nx >= size || ny >= size) {
              expect(has).toBe(false); // 盤外への接続はない
            } else {
              const ni = ny * size + nx;
              expect((mask[ni] & DIRS[opp(d)].bit) !== 0).toBe(has);
            }
          }
        }
        expect(bitSum / 2).toBe(total - 1); // 木の辺数
      }
    }
  });
});

describe("createPuzzle / evaluate", () => {
  it("解が存在し（全回転0でクリア）、初期状態はクリアでない（各サイズ100試行）", () => {
    for (const size of [5, 7, 9]) {
      const rng = mulberry32(size * 77 + 5);
      for (let trial = 0; trial < 100; trial++) {
        const p = createPuzzle(size, rng);
        // 電源は葉（端子1つ）
        expect(popcount(p.base[p.source])).toBe(1);
        // 初期状態は未クリア
        expect(evaluate(size, p).solved).toBe(false);
        // 回転をすべて0に戻すとクリア（解の存在）
        const solved = evaluate(size, { base: p.base, rot: p.rot.map(() => 0), source: p.source });
        expect(solved.solved).toBe(true);
        expect(solved.poweredCount).toBe(size * size);
      }
    }
  });
  it("クリア状態から非対称タイルを1つ回すとクリアでなくなる", () => {
    const rng = mulberry32(9);
    for (let trial = 0; trial < 100; trial++) {
      const p = createPuzzle(5, rng);
      // 回転で形が変わるタイル（直線・十字以外）を探す
      const idx = p.base.findIndex((m) => rotMask(m, 1) !== m);
      expect(idx).toBeGreaterThanOrEqual(0);
      const rot = p.rot.map(() => 0);
      rot[idx] = 1;
      expect(evaluate(5, { base: p.base, rot, source: p.source }).solved).toBe(false);
    }
  });
  it("通電集合は電源を含み、接続に従う", () => {
    const rng = mulberry32(3);
    const p = createPuzzle(5, rng);
    const ev = evaluate(5, p);
    expect(ev.powered[p.source]).toBe(true);
    expect(ev.poweredCount).toBeGreaterThanOrEqual(1);
    expect(ev.poweredCount).toBeLessThanOrEqual(25);
  });
});

describe("難易度", () => {
  it("プリセットは3段階で盤面サイズが異なる", () => {
    expect(CIRCUIT_DIFFICULTIES.length).toBe(3);
    expect(CIRCUIT_DIFFICULTIES.map((d) => d.size)).toEqual([5, 7, 9]);
  });
});
