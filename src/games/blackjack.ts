// ブラックジャック ロジック（UI 非依存の純粋モジュール）
// 標準ルール: 4デッキのシュー、ディーラーは17（ソフト17含む）で止まる、
// ブラックジャックの配当は 3:2、ダブルダウンは最初の2枚のときだけ。
// 難易度は開始チップと最低ベット額の3段階（余裕あり/標準/タイト）。
export interface BjCard {
  suit: number; // 0:♠ 1:♥ 2:♦ 3:♣
  rank: number; // 1(A)..13(K)
}

export const BJ_SUITS = ["♠", "♥", "♦", "♣"];
export const BJ_RANK_LABELS = [
  "", "A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K",
];

export function bjIsRed(suit: number): boolean {
  return suit === 1 || suit === 2;
}

export function bjCardLabel(card: BjCard): string {
  return BJ_RANK_LABELS[card.rank] + BJ_SUITS[card.suit];
}

export interface BjDifficulty {
  id: string;
  label: string;
  /** 開始チップ */
  startChips: number;
  /** 最低ベット額 */
  minBet: number;
}

export const BJ_DIFFICULTIES: BjDifficulty[] = [
  { id: "easy", label: "かんたん（開始1000・最低10）", startChips: 1000, minBet: 10 },
  { id: "normal", label: "ふつう（開始500・最低25）", startChips: 500, minBet: 25 },
  { id: "hard", label: "むずかしい（開始200・最低50）", startChips: 200, minBet: 50 },
];

export const BJ_DECKS = 4;
/** シューの残りがこの枚数を切ったら次のラウンド前に作り直す */
export const BJ_RESHUFFLE_AT = 40;

export type BjPhase = "betting" | "player" | "done";
export type BjOutcome =
  | "player-blackjack"
  | "dealer-blackjack"
  | "player-bust"
  | "dealer-bust"
  | "win"
  | "lose"
  | "push";

export interface BjState {
  shoe: BjCard[];
  player: BjCard[];
  dealer: BjCard[];
  /** 手持ちチップ（現在のベット分は差し引き済み） */
  chips: number;
  /** 現在のベット額（ダブルダウンで増える） */
  bet: number;
  phase: BjPhase;
  outcome: BjOutcome | null;
  /** このラウンドで最終的に戻ってきた額（ベット分含む） */
  payout: number;
  doubled: boolean;
  rounds: number;
}

export function bjShoe(rng: () => number = Math.random): BjCard[] {
  const shoe: BjCard[] = [];
  for (let d = 0; d < BJ_DECKS; d++) {
    for (let suit = 0; suit < 4; suit++) {
      for (let rank = 1; rank <= 13; rank++) shoe.push({ suit, rank });
    }
  }
  for (let i = shoe.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [shoe[i], shoe[j]] = [shoe[j], shoe[i]];
  }
  return shoe;
}

export function bjInitial(diff: BjDifficulty, rng: () => number = Math.random): BjState {
  return {
    shoe: bjShoe(rng),
    player: [],
    dealer: [],
    chips: diff.startChips,
    bet: 0,
    phase: "betting",
    outcome: null,
    payout: 0,
    doubled: false,
    rounds: 0,
  };
}

/** 手の合計。A は合計が21以下なら11として数える（soft=true） */
export function handValue(cards: BjCard[]): { total: number; soft: boolean } {
  let total = 0;
  let aces = 0;
  for (const c of cards) {
    if (c.rank === 1) { aces++; total += 11; }
    else total += Math.min(c.rank, 10);
  }
  let soft = aces > 0;
  while (total > 21 && aces > 0) {
    total -= 10;
    aces--;
    if (aces === 0) soft = false;
  }
  return { total, soft };
}

export function isNatural(cards: BjCard[]): boolean {
  return cards.length === 2 && handValue(cards).total === 21;
}

function clone(s: BjState): BjState {
  return {
    shoe: s.shoe.slice(),
    player: s.player.slice(),
    dealer: s.dealer.slice(),
    chips: s.chips,
    bet: s.bet,
    phase: s.phase,
    outcome: s.outcome,
    payout: s.payout,
    doubled: s.doubled,
    rounds: s.rounds,
  };
}

function drawOne(s: BjState): BjCard {
  const card = s.shoe.pop();
  if (!card) throw new Error("shoe exhausted");
  return card;
}

/** 結果を確定し、払い戻しをチップへ反映した状態を返す */
function settle(s: BjState, outcome: BjOutcome): BjState {
  let payout = 0;
  if (outcome === "player-blackjack") {
    payout = s.bet + Math.floor((s.bet * 3) / 2);
  } else if (outcome === "win" || outcome === "dealer-bust") {
    payout = s.bet * 2;
  } else if (outcome === "push") {
    payout = s.bet;
  }
  s.outcome = outcome;
  s.payout = payout;
  s.chips += payout;
  s.phase = "done";
  return s;
}

/** ディーラーが17で止まるまで引き、勝敗を確定する */
function dealerPlayAndSettle(s: BjState): BjState {
  while (handValue(s.dealer).total < 17) {
    s.dealer.push(drawOne(s));
  }
  const p = handValue(s.player).total;
  const d = handValue(s.dealer).total;
  if (d > 21) return settle(s, "dealer-bust");
  if (p > d) return settle(s, "win");
  if (p < d) return settle(s, "lose");
  return settle(s, "push");
}

/**
 * ベットして配り直す。ベット額が範囲外なら null。
 * シューの残りが少ない場合は配る前に作り直す。
 */
export function startRound(
  prev: BjState, bet: number, diff: BjDifficulty, rng: () => number = Math.random
): BjState | null {
  if (bet < diff.minBet || bet > prev.chips) return null;
  const s = clone(prev);
  if (s.shoe.length < BJ_RESHUFFLE_AT) s.shoe = bjShoe(rng);
  s.chips -= bet;
  s.bet = bet;
  s.player = [drawOne(s), drawOne(s)];
  s.dealer = [drawOne(s), drawOne(s)];
  // ※配る順はプレイヤー→ディーラーの交互が本式だが、結果には影響しない
  s.outcome = null;
  s.payout = 0;
  s.doubled = false;
  s.rounds++;
  const pNat = isNatural(s.player);
  const dNat = isNatural(s.dealer);
  if (pNat && dNat) return settle(s, "push");
  if (pNat) return settle(s, "player-blackjack");
  if (dNat) return settle(s, "dealer-blackjack");
  s.phase = "player";
  return s;
}

export function hit(s0: BjState): BjState | null {
  if (s0.phase !== "player") return null;
  const s = clone(s0);
  s.player.push(drawOne(s));
  const v = handValue(s.player).total;
  if (v > 21) return settle(s, "player-bust");
  if (v === 21) return dealerPlayAndSettle(s);
  return s;
}

export function stand(s0: BjState): BjState | null {
  if (s0.phase !== "player") return null;
  return dealerPlayAndSettle(clone(s0));
}

export function canDouble(s: BjState): boolean {
  return s.phase === "player" && s.player.length === 2 && s.chips >= s.bet;
}

/** ダブルダウン: ベットを倍にして1枚だけ引き、自動でスタンドする */
export function doubleDown(s0: BjState): BjState | null {
  if (!canDouble(s0)) return null;
  const s = clone(s0);
  s.chips -= s.bet;
  s.bet *= 2;
  s.doubled = true;
  s.player.push(drawOne(s));
  if (handValue(s.player).total > 21) return settle(s, "player-bust");
  return dealerPlayAndSettle(s);
}

/** チップが最低ベットに届かず、もう賭けられない */
export function isGameOver(s: BjState, diff: BjDifficulty): boolean {
  return s.phase !== "player" && s.chips < diff.minBet;
}

export const BJ_OUTCOME_TEXT: Record<BjOutcome, string> = {
  "player-blackjack": "ブラックジャック！",
  "dealer-blackjack": "ディーラーのブラックジャック",
  "player-bust": "バスト…",
  "dealer-bust": "ディーラーがバスト！",
  win: "勝ち！",
  lose: "負け",
  push: "プッシュ（引き分け）",
};
