// ピラミッドソリティア ロジックテスト
import { describe, it, expect } from "vitest";
import {
  PY_DIFFICULTIES, PY_TOTAL, pyDeal, pyIndex, pyRowOf, isExposed,
  wasteTop, isPair13, removeKing, removePair, drawStock, canRecycle,
  recycle, remaining, isWon, hasAnyMove, isStuck,
} from "../src/games/pyramid.js";
import type { PyCard, PyState } from "../src/games/pyramid.js";

function mulberry(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const c = (rank: number, suit = 0): PyCard => ({ suit, rank });

function emptyState(): PyState {
  return {
    pyramid: Array.from({ length: PY_TOTAL }, () => null),
    stock: [], waste: [], recyclesUsed: 0, moves: 0,
  };
}

describe("配札とインデックス", () => {
  it("ピラミッド28枚・山札24枚、全52枚が一意", () => {
    const s = pyDeal(mulberry(7));
    expect(s.pyramid.length).toBe(28);
    expect(s.stock.length).toBe(24);
    const keys = new Set([...s.pyramid, ...s.stock].map((x) => x!.suit * 13 + x!.rank));
    expect(keys.size).toBe(52);
  });
  it("pyIndex / pyRowOf が往復する", () => {
    expect(pyIndex(0, 0)).toBe(0);
    expect(pyIndex(6, 6)).toBe(27);
    for (let i = 0; i < 28; i++) {
      const r = pyRowOf(i);
      expect(pyIndex(r, 0)).toBeLessThanOrEqual(i);
      expect(i - pyIndex(r, 0)).toBeLessThanOrEqual(r);
    }
  });
});

describe("覆い判定", () => {
  it("最下段は常に露出、上段は下の2枚が両方消えるまで覆われている", () => {
    const s = emptyState();
    for (let i = 0; i < 28; i++) s.pyramid[i] = c(5);
    expect(isExposed(s, 27)).toBe(true); // 最下段
    expect(isExposed(s, 0)).toBe(false); // 頂点
    // 2段目 (index 1) は 3段目の index 3,4 に覆われる
    expect(isExposed(s, 1)).toBe(false);
    s.pyramid[3] = null;
    expect(isExposed(s, 1)).toBe(false); // 片方だけではダメ
    s.pyramid[4] = null;
    expect(isExposed(s, 1)).toBe(true);
  });
  it("空枠は露出扱いしない", () => {
    const s = emptyState();
    expect(isExposed(s, 27)).toBe(false);
  });
});

describe("取り除き", () => {
  it("K は単独で取り除ける（露出している場合のみ）", () => {
    const s = emptyState();
    s.pyramid[27] = c(13);
    const next = removeKing(s, { type: "pyramid", index: 27 })!;
    expect(next.pyramid[27]).toBeNull();
    const covered = emptyState();
    covered.pyramid[0] = c(13);
    covered.pyramid[1] = c(5);
    covered.pyramid[2] = c(5);
    expect(removeKing(covered, { type: "pyramid", index: 0 })).toBeNull();
  });
  it("合計13のペアを取り除ける。覆われている・合計違いは不可", () => {
    const s = emptyState();
    s.pyramid[27] = c(6);
    s.pyramid[26] = c(7);
    expect(isPair13(c(6), c(7))).toBe(true);
    expect(isPair13(c(6), c(6))).toBe(false);
    const next = removePair(s, { type: "pyramid", index: 27 }, { type: "pyramid", index: 26 })!;
    expect(remaining(next)).toBe(0);
    expect(isWon(next)).toBe(true);
    // 合計違い
    const bad = emptyState();
    bad.pyramid[27] = c(6);
    bad.pyramid[26] = c(6);
    expect(removePair(bad, { type: "pyramid", index: 27 }, { type: "pyramid", index: 26 })).toBeNull();
    // 同じカード同士は不可
    expect(removePair(s, { type: "pyramid", index: 27 }, { type: "pyramid", index: 27 })).toBeNull();
  });
  it("捨て札の一番上とペアにできる", () => {
    const s = emptyState();
    s.pyramid[27] = c(4);
    s.waste = [c(9), c(9, 1)];
    const next = removePair(s, { type: "pyramid", index: 27 }, { type: "waste" })!;
    expect(next.pyramid[27]).toBeNull();
    expect(next.waste.length).toBe(1);
    expect(wasteTop(next)!.suit).toBe(0);
  });
  it("捨て札の K も単独で取り除ける", () => {
    const s = emptyState();
    s.waste = [c(13)];
    const next = removeKing(s, { type: "waste" })!;
    expect(next.waste.length).toBe(0);
  });
});

describe("山札とリサイクル", () => {
  it("めくると山札の上が捨て札に移る", () => {
    const s = emptyState();
    s.stock = [c(2), c(3)];
    const next = drawStock(s)!;
    expect(next.stock.length).toBe(1);
    expect(wasteTop(next)!.rank).toBe(3);
    expect(drawStock(emptyState())).toBeNull();
  });
  it("リサイクルは順序を保ち、回数制限を守る", () => {
    const hard = PY_DIFFICULTIES[2];
    const s = emptyState();
    s.waste = [c(2), c(3), c(4)]; // めくった順
    expect(canRecycle(s, hard)).toBe(true);
    const r1 = recycle(s, hard)!;
    expect(r1.recyclesUsed).toBe(1);
    // 裏返すと最初にめくったカードが最初に出る
    const d1 = drawStock(r1)!;
    expect(wasteTop(d1)!.rank).toBe(2);
    // 1回使い切ったらもう戻せない
    const drained: PyState = { ...r1, stock: [], waste: [c(9)], recyclesUsed: 1 };
    expect(canRecycle(drained, hard)).toBe(false);
    expect(recycle(drained, hard)).toBeNull();
    // 無制限なら何度でも
    const easy = PY_DIFFICULTIES[0];
    expect(canRecycle({ ...drained, recyclesUsed: 99 }, easy)).toBe(true);
  });
});

describe("手詰まり判定", () => {
  it("山札が残っていれば詰まらない", () => {
    const s = emptyState();
    s.pyramid[27] = c(5);
    s.stock = [c(2)];
    expect(isStuck(s, PY_DIFFICULTIES[2])).toBe(false);
  });
  it("ペアも K もなく山札も尽きたら詰まり", () => {
    const s = emptyState();
    s.pyramid[27] = c(5);
    s.pyramid[26] = c(6); // 5+6=11 でペアにならない
    expect(hasAnyMove(s)).toBe(false);
    expect(isStuck(s, PY_DIFFICULTIES[2])).toBe(true);
  });
  it("捨て札とのペアがあれば詰まらない", () => {
    const s = emptyState();
    s.pyramid[27] = c(5);
    s.waste = [c(8)];
    expect(hasAnyMove(s)).toBe(true);
    expect(isStuck(s, PY_DIFFICULTIES[2])).toBe(false);
  });
  it("ランダムプレイで不変条件が保たれる", () => {
    const rng = mulberry(11);
    let s = pyDeal(rng);
    const diff = PY_DIFFICULTIES[1];
    for (let step = 0; step < 500; step++) {
      // カード総数は常に52（ピラミッド+山札+捨て札+除去済み）
      const removedCount = 52 - remaining(s) - s.stock.length - s.waste.length;
      expect(removedCount).toBeGreaterThanOrEqual(0);
      expect(removedCount % 1).toBe(0);
      if (isWon(s) || isStuck(s, diff)) break;
      // ランダムに合法手を1つ選ぶ
      const exposedIdx: number[] = [];
      for (let i = 0; i < PY_TOTAL; i++) {
        const st: PyState = s;
        if (st.pyramid[i] && (i >= 21 || (st.pyramid[pyIndex(pyRowOf(i) + 1, i - pyIndex(pyRowOf(i), 0))] == null &&
          st.pyramid[pyIndex(pyRowOf(i) + 1, i - pyIndex(pyRowOf(i), 0)) + 1] == null))) exposedIdx.push(i);
      }
      let acted = false;
      for (const i of exposedIdx) {
        if (s.pyramid[i]!.rank === 13) { s = removeKing(s, { type: "pyramid", index: i })!; acted = true; break; }
      }
      if (acted) continue;
      outer: for (const i of exposedIdx) {
        for (const j of exposedIdx) {
          if (j <= i) continue;
          const t = removePair(s, { type: "pyramid", index: i }, { type: "pyramid", index: j });
          if (t) { s = t; acted = true; break outer; }
        }
      }
      if (acted) continue;
      if (s.stock.length) { s = drawStock(s)!; continue; }
      if (canRecycle(s, diff)) { s = recycle(s, diff)!; continue; }
      break;
    }
    expect(isWon(s) || isStuck(s, diff) || s.moves > 0).toBe(true);
  });
});
