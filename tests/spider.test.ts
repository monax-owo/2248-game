// スパイダーソリティア ロジックテスト
import { describe, it, expect } from "vitest";
import {
  SP_DIFFICULTIES, createCards, spDeal, isMovableRun, canTakeFrom,
  canPlace, moveRun, dealRow, hasAnyMove, isWon, isStuck,
} from "../src/games/spider.js";
import type { SpCard, SpState } from "../src/games/spider.js";

function mulberry(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function card(suit: number, rank: number, faceUp = true): SpCard {
  return { suit, rank, faceUp };
}

function emptyState(): SpState {
  return {
    tableau: Array.from({ length: 10 }, () => []),
    stock: [], completed: 0, moves: 0,
  };
}

describe("デッキ構成", () => {
  it("全難易度で104枚、スート数が難易度どおり", () => {
    for (const d of SP_DIFFICULTIES) {
      const cards = createCards(d, mulberry(5));
      expect(cards).toHaveLength(104);
      expect(new Set(cards.map((c) => c.suit)).size).toBe(d.suits);
      for (let suit = 0; suit < d.suits; suit++) {
        expect(cards.filter((c) => c.suit === suit)).toHaveLength(104 / d.suits);
        for (let rank = 1; rank <= 13; rank++) {
          expect(cards.filter((c) => c.suit === suit && c.rank === rank)).toHaveLength(8 / d.suits);
        }
      }
    }
  });
});

describe("配札", () => {
  it("先頭4列が6枚・残り5枚、先頭だけ表向き、ストックは5山×10枚", () => {
    const s = spDeal(SP_DIFFICULTIES[0], mulberry(9));
    expect(s.tableau.map((p) => p.length)).toEqual([6, 6, 6, 6, 5, 5, 5, 5, 5, 5]);
    for (const pile of s.tableau) {
      pile.forEach((c, i) => expect(c.faceUp).toBe(i === pile.length - 1));
    }
    expect(s.stock).toHaveLength(5);
    expect(s.stock.every((g) => g.length === 10)).toBe(true);
    expect(s.completed).toBe(0);
  });
});

describe("束の移動ルール", () => {
  it("同スート連続降順だけが束で動かせる", () => {
    expect(isMovableRun([card(0, 9), card(0, 8), card(0, 7)])).toBe(true);
    expect(isMovableRun([card(0, 9), card(1, 8)])).toBe(false); // スート違い
    expect(isMovableRun([card(0, 9), card(0, 7)])).toBe(false); // 飛び
    expect(isMovableRun([card(0, 9), card(0, 8, false)])).toBe(false);
    expect(isMovableRun([card(2, 5)])).toBe(true); // 1枚は常時可
  });
  it("配置先はランク+1ならスート不問、空列は何でも可", () => {
    expect(canPlace(card(0, 7), [card(2, 8)])).toBe(true);
    expect(canPlace(card(0, 7), [card(2, 9)])).toBe(false);
    expect(canPlace(card(0, 3), [])).toBe(true);
    expect(canPlace(card(0, 7), [card(2, 8, false)])).toBe(false);
  });
  it("束を移すと裏向きがめくれる／違法手は null", () => {
    const s = emptyState();
    s.tableau[0] = [card(0, 10, false), card(0, 9), card(0, 8)];
    s.tableau[1] = [card(1, 10)];
    expect(canTakeFrom(s, 0, 1)).toBe(true);
    const next = moveRun(s, 0, 1, 1)!;
    expect(next.tableau[0]).toEqual([card(0, 10, true)]);
    expect(next.tableau[1].map((c) => c.rank)).toEqual([10, 9, 8]);
    expect(moveRun(s, 0, 1, 0)).toBeNull(); // 同じ列
    expect(moveRun(s, 0, 2, 1)).toBeNull(); // 8 は 10 の下には置けない（9 が必要）
  });
});

describe("配布", () => {
  it("各列に1枚ずつ配られる", () => {
    const s = spDeal(SP_DIFFICULTIES[1], mulberry(11));
    const before = s.tableau.map((p) => p.length);
    const next = dealRow(s)!;
    expect(next.tableau.map((p) => p.length)).toEqual(before.map((n) => n + 1));
    expect(next.stock).toHaveLength(4);
    expect(next.tableau.every((p) => p[p.length - 1].faceUp)).toBe(true);
  });
  it("空列があると配布できない", () => {
    const s = emptyState();
    s.tableau[0] = [card(0, 5)];
    s.stock = [Array.from({ length: 10 }, (_, i) => card(0, (i % 13) + 1, false))];
    expect(dealRow(s)).toBeNull();
  });
});

describe("完成列の回収", () => {
  it("K→A の同スート列がそろうと回収され、下のカードがめくれる", () => {
    const s = emptyState();
    const run: SpCard[] = [];
    for (let r = 13; r >= 2; r--) run.push(card(0, r));
    s.tableau[0] = [card(1, 4, false), ...run];
    s.tableau[1] = [card(0, 1)]; // A♠ を列0 の 2♠ の下へ付けると完成
    const next = moveRun(s, 1, 0, 0)!;
    expect(next.completed).toBe(1);
    expect(next.tableau[0]).toEqual([card(1, 4, true)]);
    expect(next.tableau[1]).toEqual([]);
  });
  it("8セット回収でクリア", () => {
    const s = emptyState();
    s.completed = 8;
    expect(isWon(s)).toBe(true);
  });
  it("手詰まり検出", () => {
    const s = emptyState();
    s.tableau[0] = [card(0, 5)];
    s.tableau[1] = [card(1, 9)];
    expect(hasAnyMove(s)).toBe(false);
    expect(isStuck(s)).toBe(true);
    s.tableau[2] = [card(2, 6)]; // 5 を 6 の下に置ける
    expect(hasAnyMove(s)).toBe(true);
    expect(isStuck(s)).toBe(false);
  });
});
