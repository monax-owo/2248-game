// ブラックジャック ロジックテスト
import { describe, it, expect } from "vitest";
import {
  BJ_DIFFICULTIES, bjShoe, bjInitial, handValue, isNatural,
  startRound, hit, stand, canDouble, doubleDown, isGameOver,
} from "../src/games/blackjack.js";
import type { BjCard, BjState } from "../src/games/blackjack.js";

function mulberry(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const c = (rank: number, suit = 0): BjCard => ({ suit, rank });

/** 指定したカード順で配られる状態を作る（shoe は末尾から引く） */
function rigged(player: BjCard[], dealer: BjCard[], rest: BjCard[], chips = 500): BjState {
  // drawOne は pop()。配布順は player,player,dealer,dealer の後、rest の先頭から引く。
  // 再シャッフル閾値（40枚）を下回らないよう、底にダミーを詰める。
  const drawOrder = [...player, ...dealer, ...rest];
  const filler: BjCard[] = Array.from({ length: 60 }, (_, i) => c(2 + (i % 9), i % 4));
  return {
    shoe: [...filler, ...drawOrder.slice().reverse()],
    player: [], dealer: [],
    chips, bet: 0, phase: "betting", outcome: null, payout: 0,
    doubled: false, rounds: 0,
  };
}

const normal = BJ_DIFFICULTIES[1];

describe("手の合計", () => {
  it("A は 11、バストするなら 1 として数える", () => {
    expect(handValue([c(1), c(9)])).toEqual({ total: 20, soft: true });
    expect(handValue([c(1), c(9), c(5)])).toEqual({ total: 15, soft: false });
    expect(handValue([c(1), c(1)])).toEqual({ total: 12, soft: true });
    expect(handValue([c(13), c(12)])).toEqual({ total: 20, soft: false });
    expect(handValue([c(1), c(13)])).toEqual({ total: 21, soft: true });
  });
  it("ナチュラル判定", () => {
    expect(isNatural([c(1), c(11)])).toBe(true);
    expect(isNatural([c(7), c(7), c(7)])).toBe(false);
    expect(isNatural([c(10), c(9)])).toBe(false);
  });
});

describe("シュー", () => {
  it("4デッキ = 208枚、一意な組み合わせが各4枚", () => {
    const shoe = bjShoe(mulberry(3));
    expect(shoe.length).toBe(208);
    const counts = new Map<string, number>();
    for (const card of shoe) {
      const k = card.suit + "-" + card.rank;
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }
    expect(counts.size).toBe(52);
    for (const v of counts.values()) expect(v).toBe(4);
  });
});

describe("ラウンド開始", () => {
  it("ベット範囲外は null", () => {
    const s = bjInitial(normal, mulberry(1));
    expect(startRound(s, normal.minBet - 1, normal)).toBeNull();
    expect(startRound(s, s.chips + 1, normal)).toBeNull();
  });
  it("配るとベットが差し引かれ、両者2枚ずつ", () => {
    const s0 = rigged([c(10), c(9)], [c(10), c(7)], []);
    const s = startRound(s0, 100, normal)!;
    expect(s.chips).toBe(400);
    expect(s.bet).toBe(100);
    expect(s.player.map((x) => x.rank)).toEqual([10, 9]);
    expect(s.dealer.map((x) => x.rank)).toEqual([10, 7]);
    expect(s.phase).toBe("player");
  });
  it("プレイヤーのナチュラルは 3:2 で即確定", () => {
    const s0 = rigged([c(1), c(13)], [c(10), c(7)], []);
    const s = startRound(s0, 100, normal)!;
    expect(s.phase).toBe("done");
    expect(s.outcome).toBe("player-blackjack");
    expect(s.payout).toBe(250);
    expect(s.chips).toBe(650);
  });
  it("両者ナチュラルはプッシュ、ディーラーのみは負け確定", () => {
    const both = startRound(rigged([c(1), c(13)], [c(1, 1), c(12, 1)], []), 100, normal)!;
    expect(both.outcome).toBe("push");
    expect(both.chips).toBe(500);
    const dealerOnly = startRound(rigged([c(10), c(9)], [c(1, 1), c(12, 1)], []), 100, normal)!;
    expect(dealerOnly.outcome).toBe("dealer-blackjack");
    expect(dealerOnly.chips).toBe(400);
  });
});

describe("ヒット/スタンド", () => {
  it("ヒットでバストすると負け", () => {
    const s0 = startRound(rigged([c(10), c(9)], [c(10), c(7)], [c(5)]), 100, normal)!;
    const s = hit(s0)!;
    expect(s.phase).toBe("done");
    expect(s.outcome).toBe("player-bust");
    expect(s.chips).toBe(400);
  });
  it("ヒットで21になると自動でディーラーの番になる", () => {
    const s0 = startRound(rigged([c(10), c(6)], [c(10), c(7)], [c(5)]), 100, normal)!;
    const s = hit(s0)!;
    expect(s.phase).toBe("done");
    expect(s.outcome).toBe("win"); // 21 vs 17
    expect(s.chips).toBe(600);
  });
  it("ディーラーは16以下で引き、17で止まる", () => {
    // dealer 10+6=16 → 2 を引いて 18 で止まる。player 19 で勝ち
    const s0 = startRound(rigged([c(10), c(9)], [c(10), c(6)], [c(2)]), 100, normal)!;
    const s = stand(s0)!;
    expect(s.dealer.length).toBe(3);
    expect(handValue(s.dealer).total).toBe(18);
    expect(s.outcome).toBe("win");
  });
  it("ディーラーはソフト17で止まる", () => {
    const s0 = startRound(rigged([c(10), c(9)], [c(1), c(6)], [c(5)]), 100, normal)!;
    const s = stand(s0)!;
    expect(s.dealer.length).toBe(2);
    expect(s.outcome).toBe("win"); // 19 vs ソフト17
  });
  it("ディーラーがバストすれば勝ち、同点はプッシュ", () => {
    const bust = stand(startRound(rigged([c(10), c(9)], [c(10), c(6)], [c(13)]), 100, normal)!)!;
    expect(bust.outcome).toBe("dealer-bust");
    expect(bust.chips).toBe(600);
    const push = stand(startRound(rigged([c(10), c(8)], [c(9), c(9, 1)], []), 100, normal)!)!;
    expect(push.outcome).toBe("push");
    expect(push.chips).toBe(500);
  });
});

describe("ダブルダウン", () => {
  it("2枚のときだけ、チップが足りれば可能", () => {
    const s0 = startRound(rigged([c(5), c(6)], [c(10), c(7)], [c(10)]), 100, normal)!;
    expect(canDouble(s0)).toBe(true);
    const poor = { ...s0, chips: 50 };
    expect(canDouble(poor)).toBe(false);
    expect(doubleDown(poor)).toBeNull();
  });
  it("ベットが倍になり1枚引いて確定、勝てば倍の払い戻し", () => {
    const s0 = startRound(rigged([c(5), c(6)], [c(10), c(7)], [c(10)]), 100, normal)!;
    const s = doubleDown(s0)!;
    expect(s.doubled).toBe(true);
    expect(s.bet).toBe(200);
    expect(s.player.length).toBe(3);
    expect(handValue(s.player).total).toBe(21);
    expect(s.outcome).toBe("win");
    expect(s.chips).toBe(300 + 400); // 500-100-100 + 400
  });
  it("ダブルでバストすれば倍額を失う", () => {
    const s0 = startRound(rigged([c(10), c(6)], [c(10), c(7)], [c(13)]), 100, normal)!;
    const s = doubleDown(s0)!;
    expect(s.outcome).toBe("player-bust");
    expect(s.chips).toBe(300);
  });
});

describe("ゲームオーバー", () => {
  it("チップが最低ベット未満なら終了", () => {
    const hard = BJ_DIFFICULTIES[2];
    const s = { ...bjInitial(hard, mulberry(2)), chips: hard.minBet - 1, phase: "done" as const };
    expect(isGameOver(s, hard)).toBe(true);
    const ok = { ...s, chips: hard.minBet };
    expect(isGameOver(ok, hard)).toBe(false);
  });
  it("ランダムプレイでもチップが負にならない", () => {
    const rng = mulberry(42);
    let s = bjInitial(normal, rng);
    for (let i = 0; i < 200 && !isGameOver(s, normal); i++) {
      const bet = Math.min(normal.minBet, s.chips);
      const r = startRound(s, bet, normal, rng);
      if (!r) break;
      s = r;
      while (s.phase === "player") {
        s = (handValue(s.player).total < 15 ? hit(s) : stand(s))!;
      }
      expect(s.chips).toBeGreaterThanOrEqual(0);
    }
  });
});
