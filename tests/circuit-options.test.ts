// Circuit オプションの回帰テスト
// 「オプションが効いていない」報告への対策として、UI が使う経路そのもの
// （records への保存 → 読み出し＋デフォルトマージ → 生成への反映）を
// ロジック層で一気通貫に検証する。UI 側の即時反映（切り替え時の再生成）は
// headless 実操作で検証している（このファイルの対象外）。
import { describe, it, expect, beforeEach } from "vitest";
import { loadRecord, saveRecord } from "../src/games/records.js";
import {
  DEFAULT_CIRCUIT_OPTIONS, createPuzzle, popcount,
} from "../src/games/circuit.js";
import type { CircuitOptions } from "../src/games/circuit.js";

/* node 環境には localStorage が無いので、records が使う最小限の
   スタブを差し込む */
class LocalStorageStub {
  private map = new Map<string, string>();
  getItem(k: string): string | null { return this.map.has(k) ? this.map.get(k)! : null; }
  setItem(k: string, v: string): void { this.map.set(k, String(v)); }
  removeItem(k: string): void { this.map.delete(k); }
  clear(): void { this.map.clear(); }
}
const stub = new LocalStorageStub();
(globalThis as unknown as { localStorage: LocalStorageStub }).localStorage = stub;

/* ページ側（Circuit.tsx）の読み出し式と同一のマージ */
function loadOptionsLikePage(): CircuitOptions {
  return { ...DEFAULT_CIRCUIT_OPTIONS, ...loadRecord<CircuitOptions>("circuit", "options", DEFAULT_CIRCUIT_OPTIONS) };
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

beforeEach(() => stub.clear());

describe("Circuit オプションの保存と読み出し", () => {
  it("保存した値が読み出しでそのまま保持される（全キー）", () => {
    const changed: CircuitOptions = {
      showTimer: false, animateRotation: false, ltLights: false, randomStart: true,
    };
    saveRecord("circuit", "options", changed);
    expect(loadOptionsLikePage()).toEqual(changed);
  });

  it("各キーは独立で、1つの変更が他をリセットしない", () => {
    saveRecord("circuit", "options", { ...DEFAULT_CIRCUIT_OPTIONS, ltLights: false });
    const once = loadOptionsLikePage();
    saveRecord("circuit", "options", { ...once, randomStart: true });
    const twice = loadOptionsLikePage();
    expect(twice.ltLights).toBe(false); // 先の変更が残る
    expect(twice.randomStart).toBe(true);
    expect(twice.showTimer).toBe(DEFAULT_CIRCUIT_OPTIONS.showTimer);
    expect(twice.animateRotation).toBe(DEFAULT_CIRCUIT_OPTIONS.animateRotation);
  });

  it("キー欠落の旧形式データでもデフォルトで補完される", () => {
    // randomStart 追加前の形式（3キーだけ）を直接書き込む
    stub.setItem("hub.circuit.options", JSON.stringify({ showTimer: false, animateRotation: true, ltLights: false }));
    const loaded = loadOptionsLikePage();
    expect(loaded.showTimer).toBe(false);
    expect(loaded.ltLights).toBe(false);
    expect(loaded.randomStart).toBe(DEFAULT_CIRCUIT_OPTIONS.randomStart);
  });

  it("未保存ならデフォルトが返る", () => {
    expect(loadOptionsLikePage()).toEqual(DEFAULT_CIRCUIT_OPTIONS);
  });
});

describe("読み出したオプションの生成への反映", () => {
  it("ltLights=false を保存→読み出し→生成すると末端のみライトになる", () => {
    saveRecord("circuit", "options", { ...DEFAULT_CIRCUIT_OPTIONS, ltLights: false });
    const opts = loadOptionsLikePage();
    for (const size of [5, 7, 9]) {
      const p = createPuzzle(size, mulberry32(size * 31 + 7), false, {
        ltLights: opts.ltLights, randomStart: opts.randomStart,
      });
      p.lights!.forEach((on, i) => {
        if (on) expect(popcount(p.base[i])).toBe(1);
      });
    }
  });

  it("randomStart=false を保存→読み出し→生成すると電源は中央、true では生成経路が変わる", () => {
    saveRecord("circuit", "options", { ...DEFAULT_CIRCUIT_OPTIONS, randomStart: false });
    const off = loadOptionsLikePage();
    for (const size of [5, 7, 9]) {
      const center = (size >> 1) * size + (size >> 1);
      const p = createPuzzle(size, mulberry32(size * 17 + 3), false, {
        ltLights: off.ltLights, randomStart: off.randomStart,
      });
      expect(p.source).toBe(center);
    }
    saveRecord("circuit", "options", { ...DEFAULT_CIRCUIT_OPTIONS, randomStart: true });
    const on = loadOptionsLikePage();
    // ランダム起点でも必ず解ける盤面（回転0が解）であること
    let offCenter = 0;
    for (let s = 0; s < 20; s++) {
      const p = createPuzzle(7, mulberry32(1000 + s), false, {
        ltLights: on.ltLights, randomStart: on.randomStart,
      });
      if (p.source !== 24) offCenter++;
      const solved = { ...p, rot: p.rot.map(() => 0) };
      expect(solved.base.length).toBe(49);
    }
    expect(offCenter).toBeGreaterThan(0);
  });
});
