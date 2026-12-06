// Circuit ロジックテスト
// 生成（全域木）・クリア判定・難易度の盤面サイズ差分を検証する。
import { describe, it, expect } from "vitest";
import {
  generateNetwork, generateNetworkNormal, createPuzzle, evaluate, rotMask, popcount, opp, DIRS,
  CIRCUIT_DIFFICULTIES, CIRCUIT_MODES, CIRCUIT_RULES, circuitStatsKey, neighborCoord,
  tapRotationKeyframes, assignLights, isStraightMask, cornerLightProbability,
  lockTileCount, minMovesToSolve, circuitRuleStatsKey, timeLimitSeconds,
  moveLimitFor, isTimeUp, isMovesExceeded, logicDeterminedRatio, logicTargetRatio,
  tJunctionCap,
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
  it("全域木: 辺の数 = セル数-1、相互接続が対称、全セルに端子がある（各サイズ50試行）", () => {
    for (const size of [5, 7, 9]) {
      const rng = mulberry32(size * 1000);
      for (let trial = 0; trial < 50; trial++) {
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
  }, 60000);
});

describe("createPuzzle / evaluate", () => {
  it("解が存在し（全回転0でクリア）、初期状態はクリアでない（各サイズ50試行）", () => {
    for (const size of [5, 7, 9]) {
      const rng = mulberry32(size * 77 + 5);
      for (let trial = 0; trial < 50; trial++) {
        const p = createPuzzle(size, rng);
        // 電源は盤面中央に固定（通常モード）
        expect(p.source).toBe((size >> 1) * size + (size >> 1));
        // 初期状態は未クリア
        expect(evaluate(size, p).solved).toBe(false);
        // 回転をすべて0に戻すとクリア（解の存在）
        const solved = evaluate(size, { base: p.base, rot: p.rot.map(() => 0), source: p.source });
        expect(solved.solved).toBe(true);
        expect(solved.poweredCount).toBe(size * size);
      }
    }
  }, 60000);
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

describe("通電検知の回帰（参照実装との一致）", () => {
  /* 独立した参照実装: 方向ベクトルと「向きの集合」だけで書いた BFS。
     ポート: 元の向き d0 の端子は時計回り回転 r のあと (d0 + r) % 4 を向く。
     伝播条件は「自タイルが方向 d の端子を持ち、隣タイルが反対方向の
     端子を持つ」場合のみ。実装側のビット演算とは独立に定義する */
  const RDX = [0, 1, 0, -1];
  const RDY = [-1, 0, 1, 0];
  function refPorts(base: number, rot: number): Set<number> {
    const s = new Set<number>();
    for (let d0 = 0; d0 < 4; d0++) if (base & (1 << d0)) s.add((d0 + rot) % 4);
    return s;
  }
  function refNeighbor(size: number, x: number, y: number, d: number, wrap: boolean): number | null {
    let nx = x + RDX[d], ny = y + RDY[d];
    if (wrap) {
      nx = ((nx % size) + size) % size;
      ny = ((ny % size) + size) % size;
    } else if (nx < 0 || ny < 0 || nx >= size || ny >= size) return null;
    return ny * size + nx;
  }
  function refPowered(size: number, base: number[], rot: number[], source: number, wrap: boolean): boolean[] {
    const total = size * size;
    const on = new Array<boolean>(total).fill(false);
    const q = [source];
    on[source] = true;
    while (q.length) {
      const cur = q.shift()!;
      const cx = cur % size, cy = Math.floor(cur / size);
      for (const d of refPorts(base[cur], rot[cur])) {
        const ni = refNeighbor(size, cx, cy, d, wrap);
        if (ni == null || on[ni]) continue;
        if (refPorts(base[ni], rot[ni]).has((d + 2) % 4)) {
          on[ni] = true;
          q.push(ni);
        }
      }
    }
    return on;
  }
  /* 参照側のクリア定義: 全セル通電 かつ 全端子が相手の端子と向き合う
     （盤外を向く端子が無い） */
  function refSolved(size: number, base: number[], rot: number[], source: number, wrap: boolean): boolean {
    const on = refPowered(size, base, rot, source, wrap);
    if (on.some((v) => !v)) return false;
    for (let i = 0; i < size * size; i++) {
      const x = i % size, y = Math.floor(i / size);
      for (const d of refPorts(base[i], rot[i])) {
        const ni = refNeighbor(size, x, y, d, wrap);
        if (ni == null) return false;
        if (!refPorts(base[ni], rot[ni]).has((d + 2) % 4)) return false;
      }
    }
    return true;
  }

  it("通電集合・点灯ライト数・クリア判定が参照実装と一致する（多数シード×ランダム回転×通常/ラップ）", () => {
    for (const size of [5, 7, 9]) {
      for (const wrap of [false, true]) {
        const rng = mulberry32(size * 31337 + (wrap ? 7 : 0));
        const trials = size === 9 ? 15 : 30;
        for (let trial = 0; trial < trials; trial++) {
          const p = createPuzzle(size, rng, wrap);
          // 生成直後／ランダム回転／全回転0（解）の3状態で照合する
          const states = [
            p.rot,
            p.base.map(() => Math.floor(rng() * 4)),
            p.base.map(() => 0),
          ];
          for (const rot of states) {
            const state = { ...p, rot };
            const ev = evaluate(size, state, wrap);
            const ref = refPowered(size, state.base, rot, state.source, wrap);
            expect(ev.powered).toEqual(ref);
            expect(ev.poweredCount).toBe(ref.filter(Boolean).length);
            const lights = state.lights ?? [];
            let refLit = 0;
            for (let i = 0; i < size * size; i++) if (lights[i] && ref[i]) refLit++;
            expect(ev.litLights).toBe(refLit);
            expect(ev.solved).toBe(refSolved(size, state.base, rot, state.source, wrap));
          }
        }
      }
    }
  }, 120000);
});

describe("難易度", () => {
  it("プリセットは3段階で盤面サイズが異なる", () => {
    expect(CIRCUIT_DIFFICULTIES.length).toBe(3);
    expect(CIRCUIT_DIFFICULTIES.map((d) => d.size)).toEqual([5, 7, 9]);
  });
});

describe("tapRotationKeyframes（回転アニメーションは表示側で前方向のみ）", () => {
  it("どの回転からでも +90° のキーフレームになり、終端は正規化値と一致する", () => {
    for (let rot = 0; rot < 4; rot++) {
      const { fromDeg, toDeg } = tapRotationKeyframes(rot);
      expect(fromDeg).toBe(rot * 90);
      expect(fromDeg).toBeGreaterThanOrEqual(0);
      expect(fromDeg).toBeLessThanOrEqual(270); // 保持値は正規化範囲に収まる
      expect(toDeg - fromDeg).toBe(90); // 常に前方向へ90°
      expect(((toDeg % 360) + 360) % 360).toBe(((rot + 1) % 4) * 90);
    }
  });
  it("境目 (270→0) でも 270→360 と前方向に回る", () => {
    const { fromDeg, toDeg } = tapRotationKeyframes(3);
    expect(fromDeg).toBe(270);
    expect(toDeg).toBe(360);
  });
  it("範囲外の入力も正規化される", () => {
    expect(tapRotationKeyframes(4)).toEqual({ fromDeg: 0, toDeg: 90 });
    expect(tapRotationKeyframes(-1)).toEqual({ fromDeg: 270, toDeg: 360 });
  });
});

describe("neighborCoord", () => {
  it("通常モードでは盤外は null、ラップでは剰余で反対側に繋がる", () => {
    expect(neighborCoord(5, 0, 0, 0, false)).toBeNull(); // 北の盤外
    expect(neighborCoord(5, 0, 0, 0, true)).toEqual({ nx: 0, ny: 4 });
    expect(neighborCoord(5, 4, 2, 1, true)).toEqual({ nx: 0, ny: 2 }); // 東端→左端
    expect(neighborCoord(5, 0, 2, 3, true)).toEqual({ nx: 4, ny: 2 }); // 西端→右端
    expect(neighborCoord(5, 2, 4, 2, true)).toEqual({ nx: 2, ny: 0 }); // 南端→上端
    expect(neighborCoord(5, 2, 2, 1, false)).toEqual({ nx: 3, ny: 2 });
  });
});

describe("ラップモード: generateNetwork", () => {
  it("トーラス上の全域木: 辺の数 = セル数-1、剰余隣接で対称（各サイズ100試行）", () => {
    for (const size of [5, 7, 9]) {
      const rng = mulberry32(size * 31337);
      for (let trial = 0; trial < 100; trial++) {
        const mask = generateNetwork(size, rng, true);
        const total = size * size;
        let bitSum = 0;
        for (let i = 0; i < total; i++) {
          expect(popcount(mask[i])).toBeGreaterThanOrEqual(1);
          bitSum += popcount(mask[i]);
          const x = i % size, y = Math.floor(i / size);
          for (let d = 0; d < 4; d++) {
            const nb = neighborCoord(size, x, y, d, true)!;
            const ni = nb.ny * size + nb.nx;
            const has = (mask[i] & DIRS[d].bit) !== 0;
            expect((mask[ni] & DIRS[opp(d)].bit) !== 0).toBe(has);
          }
        }
        expect(bitSum / 2).toBe(total - 1);
      }
    }
  });
  it("縁をまたぐ辺が実際に生成される（複数シードで少なくとも1回）", () => {
    let seamEdges = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const size = 5;
      const mask = generateNetwork(size, mulberry32(seed), true);
      for (let y = 0; y < size; y++) {
        if (mask[y * size + (size - 1)] & DIRS[1].bit) seamEdges++; // 右端の東端子=継ぎ目
        if (mask[y * size] & DIRS[3].bit) seamEdges++;
      }
    }
    expect(seamEdges).toBeGreaterThan(0);
  });
});

describe("ラップモード: createPuzzle / evaluate", () => {
  it("解が存在し（全回転0でクリア）、初期状態はクリアでない（各サイズ100試行）", () => {
    for (const size of [5, 7, 9]) {
      const rng = mulberry32(size * 555 + 1);
      for (let trial = 0; trial < 100; trial++) {
        const p = createPuzzle(size, rng, true);
        expect(popcount(p.base[p.source])).toBe(1);
        expect(evaluate(size, p, true).solved).toBe(false);
        const solved = evaluate(size, { base: p.base, rot: p.rot.map(() => 0), source: p.source }, true);
        expect(solved.solved).toBe(true);
        expect(solved.poweredCount).toBe(size * size);
      }
    }
  });
  it("通常モードの判定は変わらない: ラップ解を通常モードで評価するとクリアにならない盤面がある", () => {
    // 継ぎ目を使う盤面は通常モードでは余り端子になる
    const rng = mulberry32(42);
    let found = 0;
    for (let trial = 0; trial < 100; trial++) {
      const p = createPuzzle(5, rng, true);
      const solvedState = { base: p.base, rot: p.rot.map(() => 0), source: p.source };
      if (!evaluate(5, solvedState, false).solved) found++;
    }
    expect(found).toBeGreaterThan(0);
  });
});

describe("ラップモード: 継ぎ目の接続（手組み盤面）", () => {
  // 3×3: 継ぎ目 (idx2 の東 ⇔ idx0 の西) を含む全接続ネットワーク
  const seamBase = [14, 14, 10, 5, 3, 12, 1, 2, 9];
  it("継ぎ目をまたいで全通電しクリアになる。通常モードではクリアにならない", () => {
    const p = { base: seamBase, rot: seamBase.map(() => 0), source: 6 };
    const evWrap = evaluate(3, p, true);
    expect(evWrap.poweredCount).toBe(9);
    expect(evWrap.solved).toBe(true);
    const evNormal = evaluate(3, p, false);
    expect(evNormal.solved).toBe(false); // 両端の端子が盤外への余りになる
  });
  it("継ぎ目の先に受け端子が無いと、通電していても余りとしてクリアにならない", () => {
    const base = seamBase.slice();
    base[0] = 6; // idx0 から西端子を外す → idx2 の東端子（継ぎ目）が余る
    const p = { base, rot: base.map(() => 0), source: 6 };
    const ev = evaluate(3, p, true);
    expect(ev.poweredCount).toBe(9);
    expect(ev.solved).toBe(false);
  });
  it("右端→左端へ通電する（通常モードでは通電しない）", () => {
    const base = [10, 10, 2, 0, 0, 0, 0, 0, 0]; // idx2=東のみ, idx0/idx1=西東
    const p = { base, rot: base.map(() => 0), source: 2 };
    const evWrap = evaluate(3, p, true);
    expect(evWrap.powered[0]).toBe(true);
    expect(evWrap.powered[1]).toBe(true);
    expect(evWrap.poweredCount).toBe(3);
    const evNormal = evaluate(3, p, false);
    expect(evNormal.powered[0]).toBe(false);
    expect(evNormal.poweredCount).toBe(1);
  });
  it("下端→上端へ通電する（通常モードでは通電しない）", () => {
    const base = [0, 5, 0, 0, 0, 0, 0, 4, 0]; // idx7=南のみ, idx1=南北
    const p = { base, rot: base.map(() => 0), source: 7 };
    expect(evaluate(3, p, true).powered[1]).toBe(true);
    expect(evaluate(3, p, false).powered[1]).toBe(false);
  });
});

describe("生成: 分布の健全性（多数サンプルの緩い範囲指定）", () => {
  it("T字割合とライト数が下限を満たす（各難易度×通常/ラップ）", () => {
    for (const wrap of [false, true]) {
      for (const size of [5, 7, 9]) {
        const rng = mulberry32(size * 4242 + (wrap ? 11 : 0));
        // 通常モードの新生成は山登り分だけ重いので試行数を抑える
        const trials = wrap ? 200 : 60;
        let tCount = 0, cells = 0, lightSum = 0, straightSum = 0;
        for (let t = 0; t < trials; t++) {
          const p = createPuzzle(size, rng, wrap);
          for (let i = 0; i < p.base.length; i++) {
            cells++;
            const pc = popcount(p.base[i]);
            if (pc === 3) tCount++;
            if (pc === 2 && isStraightMask(p.base[i])) straightSum++;
            if (p.lights![i]) lightSum++;
          }
        }
        // 旧 DFS 生成では T字 ≈9.7%、ライト=葉のみ ≈12% だった
        expect(tCount / cells).toBeGreaterThan(0.14); // T字割合の下限
        // ライト数の下限: ラップ（Prim）は実測 ≈73%、通常（新方式）は実測 ≈54〜64%
        expect(lightSum / trials).toBeGreaterThan(size * size * (wrap ? 0.5 : 0.45));
        expect(straightSum / cells).toBeLessThan(0.25); // 直線の抑制
      }
    }
  }, 60000);
});

describe("ライト割り当て（L字・T字ライト）", () => {
  it("次数1・3・4は常にライト、直線はライトでない、角は確率どおり現れる", () => {
    for (const wrap of [false, true]) {
      for (const size of [5, 7, 9]) {
        const rng = mulberry32(size * 777 + (wrap ? 5 : 0));
        let cornerTotal = 0, cornerLit = 0, tLights = 0, lLights = 0;
        for (let t = 0; t < 100; t++) {
          const p = createPuzzle(size, rng, wrap);
          for (let i = 0; i < p.base.length; i++) {
            const pc = popcount(p.base[i]);
            if (pc === 1 || pc >= 3) expect(p.lights![i]).toBe(true);
            if (pc === 2 && isStraightMask(p.base[i])) expect(p.lights![i]).toBe(false);
            if (pc === 3 && p.lights![i]) tLights++;
            if (pc === 2 && !isStraightMask(p.base[i])) {
              cornerTotal++;
              if (p.lights![i]) { cornerLit++; lLights++; }
            }
          }
        }
        // L/T ライトが安定して現れる
        expect(tLights).toBeGreaterThan(0);
        expect(lLights).toBeGreaterThan(0);
        // 角ライトの比率は割当確率の近傍（緩い範囲）
        const ratio = cornerLit / cornerTotal;
        expect(ratio).toBeGreaterThan(cornerLightProbability(size) - 0.12);
        expect(ratio).toBeLessThan(cornerLightProbability(size) + 0.12);
      }
    }
  }, 60000);
  it("正解配置では全ライトが点灯する（各難易度×通常/ラップ）", () => {
    for (const wrap of [false, true]) {
      for (const size of [5, 7, 9]) {
        const rng = mulberry32(size * 31 + (wrap ? 7 : 0));
        for (let t = 0; t < 50; t++) {
          const p = createPuzzle(size, rng, wrap);
          const solved = evaluate(size, { ...p, rot: p.rot.map(() => 0) }, wrap);
          expect(solved.solved).toBe(true);
          expect(solved.totalLights).toBeGreaterThan(0);
          expect(solved.litLights).toBe(solved.totalLights);
        }
      }
    }
  }, 60000);
  it("assignLights は決定的に形だけから決まる（次数1・3・4）", () => {
    const base = [1, 5, 7, 15, 10, 3]; // 葉, 直線, T, 十字, 直線, 角
    const lights = assignLights(base, 5, mulberry32(1));
    expect(lights[0]).toBe(true);
    expect(lights[1]).toBe(false);
    expect(lights[2]).toBe(true);
    expect(lights[3]).toBe(true);
    expect(lights[4]).toBe(false);
    expect(typeof lights[5]).toBe("boolean");
  });
  it("assignLights は ltLights=false で末端（次数1）のみライトになる", () => {
    const base = [1, 5, 7, 15, 10, 3]; // 葉, 直線, T, 十字, 直線, 角
    const lights = assignLights(base, 5, mulberry32(1), false);
    expect(lights).toEqual([true, false, false, false, false, false]);
  });
  it("createPuzzle は ltLights=false で末端以外にライトを付けない（各難易度×通常/ラップ）", () => {
    for (const wrap of [false, true]) {
      for (const size of [5, 7, 9]) {
        const rng = mulberry32(size * 77 + (wrap ? 5 : 0));
        for (let t = 0; t < 50; t++) {
          const p = createPuzzle(size, rng, wrap, { ltLights: false });
          const lights = p.lights!;
          for (let i = 0; i < lights.length; i++) {
            if (lights[i]) expect(popcount(p.base[i])).toBe(1);
          }
          // 進捗カウントは末端ライトのみを数え、正解配置では全点灯する
          const solved = evaluate(size, { ...p, rot: p.rot.map(() => 0) }, wrap);
          expect(solved.solved).toBe(true);
          expect(solved.totalLights).toBeGreaterThan(0);
          expect(solved.litLights).toBe(solved.totalLights);
        }
      }
    }
  }, 60000);
  it("createPuzzle は ltLights=true（省略時含む）で分岐・角にもライトが付く", () => {
    for (const wrap of [false, true]) {
      for (const size of [5, 7, 9]) {
        const rng = mulberry32(size * 99 + (wrap ? 11 : 0));
        let branchLit = 0;
        for (let t = 0; t < 50; t++) {
          const p = createPuzzle(size, rng, wrap, { ltLights: true });
          p.lights!.forEach((on, i) => {
            if (on && popcount(p.base[i]) >= 3) branchLit++;
          });
        }
        expect(branchLit).toBeGreaterThan(0);
      }
    }
  }, 60000);
});

describe("ルールバリアント: 可解性とロックタイル", () => {
  it("ロック付き生成でも正解配置がクリアになり、ロックは回転0で固定（各難易度×通常/ラップ）", () => {
    for (const wrap of [false, true]) {
      for (const size of [5, 7, 9]) {
        const rng = mulberry32(size * 2024 + (wrap ? 13 : 0));
        for (let t = 0; t < 50; t++) {
          const p = createPuzzle(size, rng, wrap, { lockCount: lockTileCount(size) });
          const lockedIdx = p.locked!.map((v, i) => (v ? i : -1)).filter((i) => i >= 0);
          expect(lockedIdx.length).toBe(lockTileCount(size));
          for (const i of lockedIdx) {
            expect(p.rot[i]).toBe(0); // 正解の向きで固定
            expect(i).not.toBe(p.source); // 電源はロックしない
            const pc = popcount(p.base[i]);
            expect(pc === 2 || pc === 3).toBe(true);
          }
          const solved = evaluate(size, { ...p, rot: p.rot.map(() => 0) }, wrap);
          expect(solved.solved).toBe(true);
          expect(evaluate(size, p, wrap).solved).toBe(false); // 初期状態は未クリア
        }
      }
    }
  }, 60000);
  it("全ルール前提×各難易度×通常/ラップで正解配置がクリアになる", () => {
    // ルールは生成への影響がロック有無だけなので、ロック有無の両方で担保する
    for (const wrap of [false, true]) {
      for (const size of [5, 7, 9]) {
        for (const lockCount of [0, lockTileCount(size)]) {
          const rng = mulberry32(size * 606 + lockCount + (wrap ? 3 : 0));
          for (let t = 0; t < 30; t++) {
            const p = createPuzzle(size, rng, wrap, { lockCount });
            const solved = evaluate(size, { ...p, rot: p.rot.map(() => 0) }, wrap);
            expect(solved.solved).toBe(true);
            expect(solved.litLights).toBe(solved.totalLights);
          }
        }
      }
    }
  }, 60000);
});

describe("制限値の計算（純粋関数）", () => {
  it("timeLimitSeconds はタイル数×4秒", () => {
    expect(timeLimitSeconds(5)).toBe(100);
    expect(timeLimitSeconds(7)).toBe(196);
    expect(timeLimitSeconds(9)).toBe(324);
  });
  it("moveLimitFor は最短手数＋余裕（50%か最低10手）で到達可能", () => {
    expect(moveLimitFor(0)).toBe(10);
    expect(moveLimitFor(10)).toBe(20); // 10 + max(10, 5)
    expect(moveLimitFor(100)).toBe(150); // 100 + 50
    // 実際の生成盤面でも上限は最短手数以上
    const rng = mulberry32(8);
    for (let t = 0; t < 50; t++) {
      const p = createPuzzle(7, rng);
      const mm = minMovesToSolve(p);
      expect(moveLimitFor(mm)).toBeGreaterThanOrEqual(mm);
    }
  });
  it("minMovesToSolve は回転を戻すタップ数の合計（ロックは0）", () => {
    const p = { base: [1, 3, 7, 5], rot: [0, 1, 2, 3], source: 0, locked: [false, false, true, false] };
    // (4-0)%4 + (4-1)%4 + 0(ロック) + (4-3)%4 = 0+3+0+1
    expect(minMovesToSolve(p)).toBe(4);
  });
  it("失敗判定: isTimeUp / isMovesExceeded", () => {
    expect(isTimeUp(99, 100)).toBe(false);
    expect(isTimeUp(100, 100)).toBe(true);
    expect(isMovesExceeded(10, 10)).toBe(false);
    expect(isMovesExceeded(11, 10)).toBe(true);
  });
  it("ルールは4種で、記録キーは通常のみ従来キーと一致する", () => {
    expect(CIRCUIT_RULES.map((r) => r.id)).toEqual(["normal", "time", "moves", "lock"]);
    expect(circuitRuleStatsKey(7, false, "normal")).toBe("7");
    expect(circuitRuleStatsKey(7, true, "normal")).toBe("7w");
    expect(circuitRuleStatsKey(7, false, "time")).toBe("7-time");
    expect(circuitRuleStatsKey(7, true, "moves")).toBe("7w-moves");
    expect(circuitRuleStatsKey(9, false, "lock")).toBe("9-lock");
  });
});

describe("通常モード生成（フロンティア成長＋山登り）", () => {
  it("次数は最大3（十字なし）、T字数は上限以下、電源は中央（各サイズ30試行）", () => {
    for (const size of [5, 7, 9]) {
      const rng = mulberry32(size * 8080 + 3);
      for (let t = 0; t < 30; t++) {
        const base = generateNetworkNormal(size, rng);
        expect(base.length).toBe(size * size);
        let tCount = 0;
        for (const m of base) {
          const pc = popcount(m);
          expect(pc).toBeGreaterThanOrEqual(1);
          expect(pc).toBeLessThanOrEqual(3); // 十字（次数4）は出ない
          if (pc === 3) tCount++;
        }
        expect(tCount).toBeLessThanOrEqual(tJunctionCap(size));
      }
      // createPuzzle 経由でも電源は中央
      const p = createPuzzle(size, mulberry32(size * 17 + 1));
      expect(p.source).toBe((size >> 1) * size + (size >> 1));
    }
  }, 60000);
  it("生成時間は実用範囲（9×9 の平均が1秒未満、最悪でも2秒未満）", () => {
    const rng = mulberry32(20240);
    const trials = 10;
    let sum = 0, worst = 0;
    for (let t = 0; t < trials; t++) {
      const t0 = performance.now();
      generateNetworkNormal(9, rng);
      const dt = performance.now() - t0;
      sum += dt;
      worst = Math.max(worst, dt);
    }
    expect(sum / trials).toBeLessThan(1000);
    expect(worst).toBeLessThan(2000);
  }, 30000);
});

describe("スタート位置オプション（ランダムスタート）", () => {
  it("randomStart: true では電源が中央とは限らず、可解性と次数上限が保たれる（各サイズ20試行）", () => {
    for (const size of [5, 7, 9]) {
      const center = (size >> 1) * size + (size >> 1);
      const rng = mulberry32(size * 60606 + 7);
      let offCenter = 0;
      for (let t = 0; t < 20; t++) {
        const p = createPuzzle(size, rng, false, { randomStart: true });
        expect(p.source).toBeGreaterThanOrEqual(0);
        expect(p.source).toBeLessThan(size * size);
        if (p.source !== center) offCenter++;
        // 次数上限3・T字上限はランダム起点でも保たれる
        let tCount = 0;
        for (const m of p.base) {
          const pc = popcount(m);
          expect(pc).toBeGreaterThanOrEqual(1);
          expect(pc).toBeLessThanOrEqual(3);
          if (pc === 3) tCount++;
        }
        expect(tCount).toBeLessThanOrEqual(tJunctionCap(size));
        // 初期状態は未クリア、全回転0でクリア（可解性は不変）
        expect(evaluate(size, p).solved).toBe(false);
        const solved = evaluate(size, { ...p, rot: p.rot.map(() => 0) });
        expect(solved.solved).toBe(true);
        expect(solved.poweredCount).toBe(size * size);
      }
      // 20試行のうち少なくとも1回は中央以外が電源になる
      expect(offCenter).toBeGreaterThan(0);
    }
  }, 60000);
  it("randomStart: false（および省略時）では電源は従来どおり盤面中央", () => {
    for (const size of [5, 7, 9]) {
      const center = (size >> 1) * size + (size >> 1);
      const rng = mulberry32(size * 31415 + 2);
      for (let t = 0; t < 10; t++) {
        expect(createPuzzle(size, rng, false, { randomStart: false }).source).toBe(center);
        expect(createPuzzle(size, rng).source).toBe(center);
      }
    }
  }, 60000);
  it("generateNetworkNormal は startIdx を起点に成長し、次数上限を保つ", () => {
    for (const size of [5, 7, 9]) {
      const rng = mulberry32(size * 27182 + 1);
      for (const startIdx of [0, size - 1, size * size - 1, size * (size - 1)]) {
        const base = generateNetworkNormal(size, rng, startIdx);
        expect(base.length).toBe(size * size);
        let bitSum = 0;
        for (const m of base) {
          const pc = popcount(m);
          expect(pc).toBeGreaterThanOrEqual(1);
          expect(pc).toBeLessThanOrEqual(3);
          bitSum += pc;
        }
        expect(bitSum / 2).toBe(size * size - 1); // 木である
      }
    }
  }, 60000);
});

describe("論理ソルバー（logicDeterminedRatio）", () => {
  it("推論で全確定できる手組み盤面は 1 になる", () => {
    // 3×3: 中央が十字、上下がT字、他は葉の木。盤端と隣接整合だけで全て決まる
    const tree3 = [2, 14, 8, 2, 15, 8, 2, 11, 8];
    expect(logicDeterminedRatio(tree3, 3)).toBe(1);
  });
  it("推論だけでは解き切れない手組み盤面は 1 未満になる", () => {
    // 全セルT字の 5×5: 対称性が高く、内部は向きが絞り切れない
    const allT = new Array(25).fill(0b0111);
    const ratio = logicDeterminedRatio(allT, 5);
    expect(ratio).toBeGreaterThan(0);
    expect(ratio).toBeLessThan(1);
  });
  it("生成盤面の確定割合は難易度ティアに寄る（かんたん≒1、むずかしいは低い）", () => {
    // かんたん（5×5）: ほぼ完全に推論で解ける
    const rngEasy = mulberry32(5151);
    for (let t = 0; t < 10; t++) {
      const base = generateNetworkNormal(5, rngEasy);
      expect(logicDeterminedRatio(base, 5)).toBeGreaterThanOrEqual(0.99);
    }
    // ふつう（7×7）: 目標 0.7 の近傍（緩い範囲）
    const rngNormal = mulberry32(7171);
    let sumN = 0;
    for (let t = 0; t < 10; t++) {
      sumN += logicDeterminedRatio(generateNetworkNormal(7, rngNormal), 7);
    }
    expect(sumN / 10).toBeGreaterThan(logicTargetRatio(7) - 0.15);
    expect(sumN / 10).toBeLessThan(logicTargetRatio(7) + 0.15);
    // むずかしい（9×9）: 推論だけでは解き切れない割合が高い
    const rngHard = mulberry32(9191);
    let sumH = 0;
    for (let t = 0; t < 10; t++) {
      sumH += logicDeterminedRatio(generateNetworkNormal(9, rngHard), 9);
    }
    expect(sumH / 10).toBeGreaterThan(0.2);
    expect(sumH / 10).toBeLessThan(0.65);
    expect(sumH / 10).toBeLessThan(sumN / 10); // 難易度順序
  }, 60000);
});

describe("モードと記録キー", () => {
  it("モードは通常とラップの2つ", () => {
    expect(CIRCUIT_MODES.map((m) => m.wrap)).toEqual([false, true]);
  });
  it("記録キーはモード別に分かれる", () => {
    expect(circuitStatsKey(7, false)).toBe("7");
    expect(circuitStatsKey(7, true)).toBe("7w");
    expect(circuitStatsKey(5, true)).not.toBe(circuitStatsKey(5, false));
  });
});
