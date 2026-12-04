// クロンダイク ロジックテスト
import { describe, it, expect } from "vitest";
import {
  KD_DIFFICULTIES, deal, drawOrRecycle, canDrawOrRecycle,
  canPlaceOnTableau, canPlaceOnFoundation, foundationIndexFor,
  isValidRun, moveWasteToTableau, moveWasteToFoundation,
  moveTableauToTableau, moveTableauToFoundation, moveFoundationToTableau,
  autoToFoundation, legalMoves, findHint, isStuck, isWon,
} from "../src/games/klondike.js";
import type { KdCard, KdState } from "../src/games/klondike.js";

function mulberry(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function card(suit: number, rank: number, faceUp = true): KdCard {
  return { suit, rank, faceUp };
}

function emptyState(): KdState {
  return {
    stock: [], waste: [], foundations: [[], [], [], []],
    tableau: [[], [], [], [], [], [], []], recycles: 0, moves: 0,
  };
}

const easy = KD_DIFFICULTIES[0];
const normal = KD_DIFFICULTIES[1];
const hard = KD_DIFFICULTIES[2];

describe("配札", () => {
  it("場札は 1..7 枚、先頭だけ表向き、山札は24枚、全52枚が一意", () => {
    const s = deal(mulberry(42));
    expect(s.tableau.map((p) => p.length)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    for (const pile of s.tableau) {
      pile.forEach((c, i) => expect(c.faceUp).toBe(i === pile.length - 1));
    }
    expect(s.stock).toHaveLength(24);
    expect(s.waste).toHaveLength(0);
    const all = [...s.stock, ...s.tableau.flat()];
    const keys = new Set(all.map((c) => c.suit * 13 + c.rank));
    expect(keys.size).toBe(52);
  });
});

describe("山札のめくりとリサイクル", () => {
  it("かんたんは1枚ずつ、ふつうは3枚ずつめくる", () => {
    const s1 = drawOrRecycle(deal(mulberry(1)), easy)!;
    expect(s1.waste).toHaveLength(1);
    expect(s1.stock).toHaveLength(23);
    const s3 = drawOrRecycle(deal(mulberry(1)), normal)!;
    expect(s3.waste).toHaveLength(3);
    expect(s3.stock).toHaveLength(21);
    expect(s3.waste.every((c) => c.faceUp)).toBe(true);
  });
  it("山札が尽きたら捨て札を裏向きに戻し、順序が復元される", () => {
    let s = deal(mulberry(7));
    const originalTopRanks = s.stock.map((c) => c.suit * 13 + c.rank);
    while (s.stock.length > 0) s = drawOrRecycle(s, easy)!;
    expect(s.waste).toHaveLength(24);
    const recycled = drawOrRecycle(s, easy)!;
    expect(recycled.stock.map((c) => c.suit * 13 + c.rank)).toEqual(originalTopRanks);
    expect(recycled.stock.every((c) => !c.faceUp)).toBe(true);
    expect(recycled.recycles).toBe(1);
  });
  it("むずかしいはリサイクル3回までで止まる", () => {
    let s = deal(mulberry(3));
    for (let pass = 0; pass < 3; pass++) {
      while (s.stock.length > 0) s = drawOrRecycle(s, hard)!;
      s = drawOrRecycle(s, hard)!; // リサイクル
    }
    while (s.stock.length > 0) s = drawOrRecycle(s, hard)!;
    expect(s.recycles).toBe(3);
    expect(canDrawOrRecycle(s, hard)).toBe(false);
    expect(drawOrRecycle(s, hard)).toBeNull();
  });
});

describe("配置ルール", () => {
  it("場札は赤黒交互・降順のみ、空列はKのみ", () => {
    expect(canPlaceOnTableau(card(0, 7), card(1, 8))).toBe(true); // 黒7 on 赤8
    expect(canPlaceOnTableau(card(1, 7), card(2, 8))).toBe(false); // 赤同士
    expect(canPlaceOnTableau(card(0, 7), card(1, 9))).toBe(false); // ランク違い
    expect(canPlaceOnTableau(card(0, 13), null)).toBe(true);
    expect(canPlaceOnTableau(card(0, 12), null)).toBe(false);
    expect(canPlaceOnTableau(card(0, 7), card(1, 8, false))).toBe(false); // 裏向き不可
  });
  it("組札はAから同スート昇順", () => {
    expect(canPlaceOnFoundation(card(2, 1), [])).toBe(true);
    expect(canPlaceOnFoundation(card(2, 2), [])).toBe(false);
    expect(canPlaceOnFoundation(card(2, 2), [card(2, 1)])).toBe(true);
    expect(canPlaceOnFoundation(card(0, 2), [card(2, 1)])).toBe(false);
  });
  it("組札インデックスはスートで決まる", () => {
    const s = emptyState();
    s.foundations[0] = [card(1, 1), card(1, 2)];
    expect(foundationIndexFor(s, card(1, 3))).toBe(0);
    expect(foundationIndexFor(s, card(1, 5))).toBe(-1);
    expect(foundationIndexFor(s, card(0, 1))).toBe(1); // 空きへ
    expect(foundationIndexFor(s, card(0, 2))).toBe(-1);
  });
  it("束の正しさ判定", () => {
    expect(isValidRun([card(0, 8), card(1, 7), card(3, 6)])).toBe(true);
    expect(isValidRun([card(0, 8), card(3, 7)])).toBe(false); // 黒同士
    expect(isValidRun([card(0, 8), card(1, 6)])).toBe(false); // 飛んでいる
    expect(isValidRun([card(0, 8), card(1, 7, false)])).toBe(false);
    expect(isValidRun([])).toBe(false);
  });
});

describe("移動", () => {
  it("場札の束を移すと裏向きカードがめくれる", () => {
    const s = emptyState();
    s.tableau[0] = [card(0, 9, false), card(1, 8)];
    s.tableau[1] = [card(3, 9)];
    const next = moveTableauToTableau(s, 0, 1, 1)!;
    expect(next).not.toBeNull();
    expect(next.tableau[0]).toEqual([card(0, 9, true)]);
    expect(next.tableau[1].map((c) => c.rank)).toEqual([9, 8]);
    expect(s.tableau[0][0].faceUp).toBe(false); // 元は不変
  });
  it("捨て札→場札／場札→組札／組札→場札", () => {
    const s = emptyState();
    s.waste = [card(2, 5)];
    s.tableau[0] = [card(0, 6)];
    const a = moveWasteToTableau(s, 0)!;
    expect(a.tableau[0].map((c) => c.rank)).toEqual([6, 5]);
    expect(moveWasteToTableau(s, 1)).toBeNull(); // 空列に5は置けない

    const t = emptyState();
    t.tableau[2] = [card(3, 1)];
    const b = moveTableauToFoundation(t, 2)!;
    expect(b.foundations.flat()).toHaveLength(1);
    const c = moveFoundationToTableau(b, 0, 0);
    expect(c).toBeNull(); // A の下には何も置けない対象がない（空列はKのみ）
  });
  it("自動で組札へ集める", () => {
    const s = emptyState();
    s.waste = [card(0, 2)];
    s.foundations[0] = [card(0, 1)];
    s.tableau[0] = [card(1, 1)];
    const { state, moved } = autoToFoundation(s);
    expect(moved).toBe(true);
    expect(state.foundations.flat()).toHaveLength(3);
  });
});

describe("ヒントと手詰まり", () => {
  it("合法手があればヒントを返し、手詰まりでなければ検出しない", () => {
    const s = emptyState();
    s.waste = [card(0, 7)];
    s.tableau[0] = [card(1, 8)];
    expect(findHint(s)).not.toBeNull();
    expect(legalMoves(s).length).toBeGreaterThan(0);
    expect(isStuck(s, easy)).toBe(false);
  });
  it("動かせる手がなく山札もなければ手詰まり", () => {
    const s = emptyState();
    s.tableau[0] = [card(0, 5)];
    s.tableau[1] = [card(3, 9)];
    expect(findHint(s)).toBeNull();
    expect(isStuck(s, easy)).toBe(true);
  });
  it("山札が残っていれば手詰まりではない", () => {
    const s = emptyState();
    s.stock = [card(0, 5, false)];
    s.tableau[0] = [card(0, 5)];
    expect(isStuck(s, easy)).toBe(false);
  });
  it("クリア判定", () => {
    const s = emptyState();
    for (let f = 0; f < 4; f++) {
      for (let r = 1; r <= 13; r++) s.foundations[f].push(card(f, r));
    }
    expect(isWon(s)).toBe(true);
    s.foundations[0].pop();
    expect(isWon(s)).toBe(false);
  });
});
