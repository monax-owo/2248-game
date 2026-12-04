// ゴルフソリティア ロジックテスト
import { describe, it, expect } from "vitest";
import {
  GF_DIFFICULTIES, GF_TABLEAU_TOTAL, gfDeal, canPlayOn, playFromColumn,
  drawStock, tableauRemaining, clearedCount, isWon, hasPlayable, isStuck,
} from "../src/games/golf.js";
import type { GfCard, GfState } from "../src/games/golf.js";

function mulberry(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const c = (rank: number, suit = 0): GfCard => ({ suit, rank });

function emptyState(): GfState {
  return {
    tableau: Array.from({ length: 7 }, () => []),
    stock: [], waste: [], moves: 0,
  };
}

const easy = GF_DIFFICULTIES[0];
const normal = GF_DIFFICULTIES[1];
const hard = GF_DIFFICULTIES[2];

describe("配札", () => {
  it("7列×5枚、山札は難易度どおり、全カード一意", () => {
    for (const diff of GF_DIFFICULTIES) {
      const s = gfDeal(diff, mulberry(5));
      expect(s.tableau.map((p) => p.length)).toEqual([5, 5, 5, 5, 5, 5, 5]);
      expect(s.stock.length).toBe(diff.stockCount);
      const keys = new Set(
        [...s.tableau.flat(), ...s.stock].map((x) => x.suit * 13 + x.rank)
      );
      expect(keys.size).toBe(GF_TABLEAU_TOTAL + diff.stockCount);
    }
  });
});

describe("±1 ルールとラップ", () => {
  it("±1 なら重ねられる、離れていれば不可", () => {
    const s = emptyState();
    s.waste = [c(7)];
    expect(canPlayOn(c(6), s, normal)).toBe(true);
    expect(canPlayOn(c(8), s, normal)).toBe(true);
    expect(canPlayOn(c(7), s, normal)).toBe(false);
    expect(canPlayOn(c(9), s, normal)).toBe(false);
  });
  it("捨て札が空なら何も重ねられない（先に山札をめくる）", () => {
    const s = emptyState();
    expect(canPlayOn(c(6), s, easy)).toBe(false);
  });
  it("K と A はラップありのときだけつながる", () => {
    const s = emptyState();
    s.waste = [c(13)];
    expect(canPlayOn(c(1), s, easy)).toBe(true);
    expect(canPlayOn(c(1), s, normal)).toBe(false);
    expect(canPlayOn(c(12), s, normal)).toBe(true); // Q は通常どおり可
    const s2 = emptyState();
    s2.waste = [c(1)];
    expect(canPlayOn(c(13), s2, easy)).toBe(true);
    expect(canPlayOn(c(13), s2, hard)).toBe(false);
    expect(canPlayOn(c(2), s2, hard)).toBe(true);
  });
});

describe("プレイ進行", () => {
  it("重ねると列から減り、捨て札の上が差し替わる", () => {
    const s = emptyState();
    s.tableau[0] = [c(3), c(8)];
    s.waste = [c(7)];
    const next = playFromColumn(s, 0, normal)!;
    expect(next.tableau[0].map((x) => x.rank)).toEqual([3]);
    expect(next.waste[next.waste.length - 1].rank).toBe(8);
    expect(tableauRemaining(next)).toBe(tableauRemaining(s) - 1);
    expect(clearedCount(gfDeal(normal, mulberry(9)))).toBe(0);
    // 重ねられないカードは null
    expect(playFromColumn(next, 0, normal)).toBeNull(); // 3 vs 8
  });
  it("山札をめくると捨て札に移る。尽きたら null", () => {
    const s = emptyState();
    s.stock = [c(4)];
    const next = drawStock(s)!;
    expect(next.stock.length).toBe(0);
    expect(next.waste.length).toBe(1);
    expect(drawStock(next)).toBeNull();
  });
  it("全部はければ勝ち", () => {
    const s = emptyState();
    expect(tableauRemaining(s)).toBe(0);
    expect(isWon(s)).toBe(true);
    s.tableau[3] = [c(5)];
    expect(isWon(s)).toBe(false);
  });
});

describe("手詰まり検出", () => {
  it("山札が残っていれば詰まらない", () => {
    const s = emptyState();
    s.tableau[0] = [c(5)];
    s.waste = [c(9)];
    s.stock = [c(2)];
    expect(hasPlayable(s, normal)).toBe(false);
    expect(isStuck(s, normal)).toBe(false);
  });
  it("山札が尽き、重ねられるカードもなければ詰まり", () => {
    const s = emptyState();
    s.tableau[0] = [c(5)];
    s.tableau[1] = [c(11)];
    s.waste = [c(9)];
    expect(isStuck(s, normal)).toBe(true);
  });
  it("ラップで救われる場合は詰まらない（かんたん）", () => {
    const s = emptyState();
    s.tableau[0] = [c(1)];
    s.waste = [c(13)];
    expect(isStuck(s, easy)).toBe(false);
    expect(isStuck(s, normal)).toBe(true);
  });
  it("貪欲プレイでも不変条件が保たれる", () => {
    const rng = mulberry(23);
    let s = gfDeal(normal, rng);
    for (let step = 0; step < 100; step++) {
      expect(tableauRemaining(s) + s.waste.length + s.stock.length).toBe(
        GF_TABLEAU_TOTAL + normal.stockCount
      );
      if (isWon(s) || isStuck(s, normal)) break;
      let acted = false;
      for (let col = 0; col < 7; col++) {
        const t = playFromColumn(s, col, normal);
        if (t) { s = t; acted = true; break; }
      }
      if (!acted) {
        const t = drawStock(s);
        if (!t) break;
        s = t;
      }
    }
    expect(isWon(s) || isStuck(s, normal)).toBe(true);
  });
});
