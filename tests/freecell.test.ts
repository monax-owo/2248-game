// フリーセル ロジックテスト
import { describe, it, expect } from "vitest";
import {
  FC_DIFFICULTIES, fcDeal, emptyFreeCells, emptyColumns, maxMoveCount,
  canPlaceOnTableau, isValidSequence, moveTableauToFreecell,
  moveFreecellToTableau, moveFreecellToFoundation, moveTableauToTableau,
  moveTableauToFoundation, fcAutoToFoundation, hasAnyMove, isWon, isStuck,
} from "../src/games/freecell.js";
import type { FcCard, FcState } from "../src/games/freecell.js";

function mulberry(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function card(suit: number, rank: number): FcCard {
  return { suit, rank };
}

function emptyState(): FcState {
  return {
    freecells: [null, null, null, null],
    foundations: [[], [], [], []],
    tableau: Array.from({ length: 8 }, () => []),
    moves: 0,
  };
}

const easy = FC_DIFFICULTIES[0];
const normal = FC_DIFFICULTIES[1];
const hard = FC_DIFFICULTIES[2];

describe("配札", () => {
  it("8列に 7,7,7,7,6,6,6,6 枚、全52枚が一意", () => {
    const s = fcDeal(mulberry(21));
    expect(s.tableau.map((p) => p.length)).toEqual([7, 7, 7, 7, 6, 6, 6, 6]);
    const keys = new Set(s.tableau.flat().map((c) => c.suit * 13 + c.rank));
    expect(keys.size).toBe(52);
    expect(s.freecells).toEqual([null, null, null, null]);
  });
});

describe("移動可能枚数の計算", () => {
  it("(1 + 空きセル) × 2^(空き列)", () => {
    const s = emptyState();
    s.tableau[0] = [card(0, 5)];
    // 空き列7、空きセル4（かんたん）→ (1+4)×2^7
    expect(emptyColumns(s)).toBe(7);
    expect(maxMoveCount(s, easy)).toBe(5 * 128);
    // 空き列へ移すときは移動先の列を数えない
    expect(maxMoveCount(s, easy, true)).toBe(5 * 64);
  });
  it("難易度で使えるセル数が変わり、容量に効く", () => {
    const s = emptyState();
    s.tableau[0] = [card(0, 5)];
    s.tableau[1] = [card(1, 6)];
    // 空き列6。かんたん: (1+4)×64=320 / ふつう: (1+3)×64=256 / むずかしい: (1+2)×64=192
    expect(maxMoveCount(s, easy)).toBe(320);
    expect(maxMoveCount(s, normal)).toBe(256);
    expect(maxMoveCount(s, hard)).toBe(192);
    // セルを1つ埋めると減る
    s.freecells[0] = card(2, 3);
    expect(emptyFreeCells(s, easy)).toBe(3);
    expect(maxMoveCount(s, easy)).toBe(256);
    // むずかしいでは3枠目以降は使えない（埋まっていても空きに数えない）
    expect(emptyFreeCells(s, hard)).toBe(1);
  });
  it("容量を超える束は動かせない", () => {
    const s = emptyState();
    // 空きセル0（全部埋める）・空き列0 の状態で容量は1
    s.freecells = [card(0, 1), card(0, 2), card(0, 3), card(0, 4)];
    for (let c = 0; c < 8; c++) s.tableau[c] = [card(1, 13)];
    s.tableau[0] = [card(0, 8), card(1, 7), card(3, 6)]; // 正しい3枚の並び
    s.tableau[1] = [card(2, 9)];
    expect(maxMoveCount(s, easy)).toBe(1);
    expect(moveTableauToTableau(s, 0, 0, 1, easy)).toBeNull(); // 3枚は無理
    expect(moveTableauToTableau(s, 0, 2, 1, easy)).toBeNull(); // 6 は 9 の下ではない
    s.tableau[1] = [card(2, 7)];
    expect(moveTableauToTableau(s, 0, 2, 1, easy)).not.toBeNull(); // 末尾1枚は可
  });
});

describe("配置と並び", () => {
  it("場札は赤黒交互・降順、空列はなんでも可", () => {
    expect(canPlaceOnTableau(card(0, 7), card(1, 8))).toBe(true);
    expect(canPlaceOnTableau(card(1, 7), card(2, 8))).toBe(false);
    expect(canPlaceOnTableau(card(0, 7), null)).toBe(true);
    expect(isValidSequence([card(0, 9), card(1, 8), card(3, 7)])).toBe(true);
    expect(isValidSequence([card(0, 9), card(3, 8)])).toBe(false);
    expect(isValidSequence([card(0, 9), card(1, 7)])).toBe(false);
  });
});

describe("フリーセルとホームセル", () => {
  it("場札→フリーセル→場札と往復できる", () => {
    const s = emptyState();
    s.tableau[0] = [card(0, 5)];
    s.tableau[1] = [card(1, 6)];
    const a = moveTableauToFreecell(s, 0, easy)!;
    expect(a.freecells[0]).toEqual(card(0, 5));
    expect(a.tableau[0]).toEqual([]);
    const b = moveFreecellToTableau(a, 0, 1)!;
    expect(b.tableau[1].map((c) => c.rank)).toEqual([6, 5]);
  });
  it("難易度で使えるセルを超えて置けない", () => {
    const s = emptyState();
    s.freecells[0] = card(0, 9);
    s.freecells[1] = card(1, 9);
    s.tableau[0] = [card(2, 5)];
    expect(moveTableauToFreecell(s, 0, hard)).toBeNull(); // 2枠とも使用中
    expect(moveTableauToFreecell(s, 0, easy)).not.toBeNull();
  });
  it("ホームセルは A から同スート昇順、自動回収も効く", () => {
    const s = emptyState();
    s.freecells[0] = card(2, 1);
    s.tableau[0] = [card(2, 2)];
    const a = moveFreecellToFoundation(s, 0)!;
    expect(a.foundations.flat()).toHaveLength(1);
    const { state, moved } = fcAutoToFoundation(a);
    expect(moved).toBe(true);
    expect(state.foundations.flat()).toHaveLength(2);
    expect(moveTableauToFoundation(s, 0)).toBeNull(); // A が先
  });
  it("クリアと手詰まり", () => {
    const s = emptyState();
    for (let f = 0; f < 4; f++) {
      for (let r = 1; r <= 13; r++) s.foundations[f].push(card(f, r));
    }
    expect(isWon(s)).toBe(true);

    const t = emptyState();
    t.freecells = [card(0, 3), card(0, 4), card(0, 5), card(0, 6)];
    t.tableau[0] = [card(0, 8)];
    t.tableau[1] = [card(3, 11)];
    for (let c = 2; c < 8; c++) t.tableau[c] = [card(1, 13)];
    expect(hasAnyMove(t, easy)).toBe(false);
    expect(isStuck(t, easy)).toBe(true);
  });
});
