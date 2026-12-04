// バックギャモン ロジックテスト
import { describe, it, expect } from "vitest";
import {
  bgInitial, bgEmpty, rollDice, canBearOff, singleMoves, applyMove,
  applySequence, legalSequences, pipCount, isWon, totalCheckers,
  chooseCpuSequence,
} from "../src/games/backgammon.js";
import type { BgState } from "../src/games/backgammon.js";

function mulberry(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function set(s: BgState, i: number, owner: "player" | "cpu", count: number): void {
  s.points[i] = { owner, count };
}

describe("初期配置", () => {
  it("両者15枚、点対称、ピップは167", () => {
    const s = bgInitial();
    expect(totalCheckers(s, "player")).toBe(15);
    expect(totalCheckers(s, "cpu")).toBe(15);
    expect(pipCount(s, "player")).toBe(167);
    expect(pipCount(s, "cpu")).toBe(167);
    for (let i = 0; i < 24; i++) {
      const mirror = s.points[23 - i];
      expect(s.points[i].count).toBe(mirror.count);
    }
  });
  it("サイコロは 1〜6", () => {
    const rng = mulberry(1);
    for (let i = 0; i < 100; i++) {
      const [a, b] = rollDice(rng);
      expect(a).toBeGreaterThanOrEqual(1);
      expect(a).toBeLessThanOrEqual(6);
      expect(b).toBeGreaterThanOrEqual(1);
      expect(b).toBeLessThanOrEqual(6);
    }
  });
});

describe("移動の基本", () => {
  it("相手の2枚以上のポイントには入れない", () => {
    const s = bgEmpty();
    set(s, 10, "player", 1);
    set(s, 7, "cpu", 2);
    s.off.player = 14;
    const moves = singleMoves(s, "player", 3);
    expect(moves.find((m) => m.from === 10)).toBeUndefined();
  });
  it("相手のブロットはヒットしてバーへ送る", () => {
    const s = bgEmpty();
    set(s, 10, "player", 1);
    set(s, 7, "cpu", 1);
    s.off.player = 14;
    s.off.cpu = 14;
    const move = singleMoves(s, "player", 3)[0];
    expect(move.hit).toBe(true);
    const next = applyMove(s, "player", move);
    expect(next.points[7]).toEqual({ owner: "player", count: 1 });
    expect(next.bar.cpu).toBe(1);
    expect(totalCheckers(next, "cpu")).toBe(15);
  });
  it("バーに駒があるときは侵入しかできない（プレイヤーは 24-目）", () => {
    const s = bgEmpty();
    s.bar.player = 1;
    set(s, 10, "player", 1);
    s.off.player = 13;
    const moves = singleMoves(s, "player", 4);
    expect(moves.length).toBe(1);
    expect(moves[0].from).toBe("bar");
    expect(moves[0].to).toBe(20);
  });
  it("CPU のバー侵入は 目-1 のポイント", () => {
    const s = bgEmpty();
    s.bar.cpu = 1;
    s.off.cpu = 14;
    const moves = singleMoves(s, "cpu", 4);
    expect(moves.length).toBe(1);
    expect(moves[0].to).toBe(3);
  });
  it("侵入先がブロックされていたら入れない", () => {
    const s = bgEmpty();
    s.bar.player = 1;
    s.off.player = 14;
    set(s, 20, "cpu", 2);
    expect(singleMoves(s, "player", 4).length).toBe(0);
  });
});

describe("シーケンス生成", () => {
  it("ゾロ目は4回分使える", () => {
    const s = bgEmpty();
    set(s, 20, "player", 4);
    s.off.player = 11;
    const seqs = legalSequences(s, "player", [2, 2]);
    expect(seqs.length).toBeGreaterThan(0);
    for (const seq of seqs) expect(seq.length).toBe(4);
  });
  it("両方の目を使える局面では2手のシーケンスだけが残る", () => {
    const s = bgInitial();
    const seqs = legalSequences(s, "player", [3, 1]);
    expect(seqs.length).toBeGreaterThan(0);
    for (const seq of seqs) expect(seq.length).toBe(2);
  });
  it("片方しか使えない場合は大きい目を使う（小さい目は使えない）", () => {
    const s = bgEmpty();
    set(s, 9, "player", 1);
    s.off.player = 14;
    set(s, 3, "cpu", 2); // 9→7→3 と 9→5→3 の両経路の着地点を塞ぐ
    s.off.cpu = 13;
    // die2: 9→7 可、その後 die4 は 7→3 がブロック。die4: 9→5 可、その後 die2 は 5→3 ブロック
    const seqs = legalSequences(s, "player", [2, 4]);
    expect(seqs.length).toBeGreaterThan(0);
    for (const seq of seqs) {
      expect(seq.length).toBe(1);
      expect(seq[0].die).toBe(4);
    }
  });
  it("動けない局面では空シーケンスが返る", () => {
    const s = bgEmpty();
    s.bar.player = 1;
    s.off.player = 14;
    for (let i = 18; i < 24; i++) set(s, i, "cpu", 2);
    s.off.cpu = 3;
    const seqs = legalSequences(s, "player", [3, 4]);
    expect(seqs.every((seq) => seq.length === 0)).toBe(true);
  });
});

describe("ベアリングオフ", () => {
  it("条件: バーなし＆全駒ホーム内", () => {
    const s = bgEmpty();
    set(s, 3, "player", 2);
    s.off.player = 13;
    expect(canBearOff(s, "player")).toBe(true);
    set(s, 10, "player", 1);
    s.off.player = 12;
    expect(canBearOff(s, "player")).toBe(false);
    const s2 = bgEmpty();
    s2.bar.player = 1;
    set(s2, 3, "player", 2);
    s2.off.player = 12;
    expect(canBearOff(s2, "player")).toBe(false);
  });
  it("ちょうどの目でオフできる", () => {
    const s = bgEmpty();
    set(s, 2, "player", 1);
    s.off.player = 14;
    const moves = singleMoves(s, "player", 3);
    expect(moves.length).toBe(1);
    expect(moves[0].to).toBe("off");
  });
  it("大きい目でのオフは、奥に自駒がない一番奥の駒だけ", () => {
    const s = bgEmpty();
    set(s, 2, "player", 1);
    set(s, 0, "player", 1);
    s.off.player = 13;
    const moves = singleMoves(s, "player", 5);
    // 2番の駒はオフ可（奥に自駒なし）。0番の駒は2番に自駒があるので不可
    expect(moves.length).toBe(1);
    expect(moves[0].from).toBe(2);
  });
  it("15枚オフで勝ち", () => {
    const s = bgEmpty();
    s.off.player = 15;
    expect(isWon(s, "player")).toBe(true);
    expect(isWon(s, "cpu")).toBe(false);
  });
});

describe("CPU", () => {
  it("返す手は必ず合法シーケンスに含まれる", () => {
    const rng = mulberry(9);
    const s = bgInitial();
    for (const level of [0, 1, 2] as const) {
      const seq = chooseCpuSequence(s, [4, 2], level, rng);
      const legal = legalSequences(s, "cpu", [4, 2]);
      const key = (q: typeof seq) => q.map((m) => `${m.from}>${m.to}:${m.die}`).join("|");
      expect(legal.map(key)).toContain(key(seq));
    }
  });
  it("貪欲以上の CPU は取れるヒットを取る", () => {
    const s = bgEmpty();
    set(s, 5, "cpu", 1); // CPU の駒
    set(s, 8, "player", 1); // プレイヤーのブロット（CPU は増加方向へ進む）
    s.off.cpu = 14;
    s.off.player = 14;
    // die 3 で 5→8 ヒット可能。他の手は die 5 で 5→10
    for (const level of [1, 2] as const) {
      const seq = chooseCpuSequence(s, [3, 5], level, mulberry(2));
      expect(seq.some((m) => m.hit)).toBe(true);
    }
  });
});

describe("フルゲームシミュレーション", () => {
  it("ランダム対戦でも駒数保存を保って必ず決着する", () => {
    const rng = mulberry(77);
    let s = bgInitial();
    let turns = 0;
    while (!isWon(s, "player") && !isWon(s, "cpu") && turns < 3000) {
      const who = turns % 2 === 0 ? "player" : "cpu";
      const dice = rollDice(rng);
      const seqs = legalSequences(s, who, dice);
      const seq = seqs[Math.floor(rng() * seqs.length)];
      s = applySequence(s, who, seq);
      expect(totalCheckers(s, "player")).toBe(15);
      expect(totalCheckers(s, "cpu")).toBe(15);
      turns++;
    }
    expect(turns).toBeLessThan(3000);
    expect(isWon(s, "player") || isWon(s, "cpu")).toBe(true);
  });
});
