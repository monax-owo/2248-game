// バックギャモン ロジック（UI 非依存の純粋モジュール）
// ポイントは 0〜23。プレイヤーは 23→0 方向へ進みホームは 0〜5、
// CPU は 0→23 方向へ進みホームは 18〜23。
// ルール: バー優先、ヒット、ベアリングオフ、ゾロ目は4回分、
// 「両方の目を使えるなら使う／片方だけなら大きい目を使う」を
// 合法手シーケンスの最大化で実装する。
export type BgOwner = "player" | "cpu";

export interface BgPoint {
  owner: BgOwner | null;
  count: number;
}

export interface BgState {
  points: BgPoint[];
  bar: Record<BgOwner, number>;
  off: Record<BgOwner, number>;
}

export interface BgMove {
  from: number | "bar";
  to: number | "off";
  die: number;
  hit: boolean;
}

export interface BgDifficulty {
  id: string;
  label: string;
  /** 0: ランダム寄り / 1: 貪欲 / 2: 複数手評価 */
  cpuLevel: 0 | 1 | 2;
}

export const BG_DIFFICULTIES: BgDifficulty[] = [
  { id: "easy", label: "かんたん（CPUランダム寄り）", cpuLevel: 0 },
  { id: "normal", label: "ふつう（CPU貪欲）", cpuLevel: 1 },
  { id: "hard", label: "むずかしい（CPU先読み評価）", cpuLevel: 2 },
];

export function other(who: BgOwner): BgOwner {
  return who === "player" ? "cpu" : "player";
}

export function bgInitial(): BgState {
  const points: BgPoint[] = Array.from({ length: 24 }, () => ({ owner: null, count: 0 }));
  const set = (i: number, owner: BgOwner, count: number) => { points[i] = { owner, count }; };
  // プレイヤー（23→0 へ進む）
  set(23, "player", 2);
  set(12, "player", 5);
  set(7, "player", 3);
  set(5, "player", 5);
  // CPU（0→23 へ進む、プレイヤーと点対称）
  set(0, "cpu", 2);
  set(11, "cpu", 5);
  set(16, "cpu", 3);
  set(18, "cpu", 5);
  return { points, bar: { player: 0, cpu: 0 }, off: { player: 0, cpu: 0 } };
}

export function bgEmpty(): BgState {
  return {
    points: Array.from({ length: 24 }, () => ({ owner: null, count: 0 })),
    bar: { player: 0, cpu: 0 },
    off: { player: 0, cpu: 0 },
  };
}

function clone(s: BgState): BgState {
  return {
    points: s.points.map((p) => ({ ...p })),
    bar: { ...s.bar },
    off: { ...s.off },
  };
}

export function rollDice(rng: () => number = Math.random): [number, number] {
  return [1 + Math.floor(rng() * 6), 1 + Math.floor(rng() * 6)];
}

function homeRange(who: BgOwner): [number, number] {
  return who === "player" ? [0, 5] : [18, 23];
}

/** ベアリングオフできる状態か（バーなし＆全駒がホーム内） */
export function canBearOff(s: BgState, who: BgOwner): boolean {
  if (s.bar[who] > 0) return false;
  const [lo, hi] = homeRange(who);
  for (let i = 0; i < 24; i++) {
    if (i >= lo && i <= hi) continue;
    const p = s.points[i];
    if (p.owner === who && p.count > 0) return false;
  }
  return true;
}

/** 移動先インデックス（数値 / "off" / null=不可）を返す */
function destFor(s: BgState, who: BgOwner, from: number | "bar", die: number): number | "off" | null {
  const opp = other(who);
  let to: number;
  if (from === "bar") {
    to = who === "player" ? 24 - die : die - 1;
  } else if (who === "player") {
    to = from - die;
    if (to < 0) {
      if (!canBearOff(s, who)) return null;
      if (to === -1) return "off";
      // 大きい目でのオフは、その駒より奥（大きい番号）に自駒がないときだけ
      for (let i = from + 1; i <= 5; i++) {
        if (s.points[i].owner === who && s.points[i].count > 0) return null;
      }
      return "off";
    }
  } else {
    to = from + die;
    if (to > 23) {
      if (!canBearOff(s, who)) return null;
      if (to === 24) return "off";
      for (let i = 18; i < from; i++) {
        if (s.points[i].owner === who && s.points[i].count > 0) return null;
      }
      return "off";
    }
  }
  const p = s.points[to];
  if (p.owner === opp && p.count >= 2) return null; // ブロックされている
  return to;
}

/** 指定した目1つ分の合法手をすべて返す */
export function singleMoves(s: BgState, who: BgOwner, die: number): BgMove[] {
  const moves: BgMove[] = [];
  const tryFrom = (from: number | "bar") => {
    const to = destFor(s, who, from, die);
    if (to === null) return;
    const hit = to !== "off" && s.points[to].owner === other(who) && s.points[to].count === 1;
    moves.push({ from, to, die, hit });
  };
  if (s.bar[who] > 0) {
    tryFrom("bar");
    return moves;
  }
  for (let i = 0; i < 24; i++) {
    if (s.points[i].owner === who && s.points[i].count > 0) tryFrom(i);
  }
  return moves;
}

export function applyMove(s0: BgState, who: BgOwner, move: BgMove): BgState {
  const s = clone(s0);
  if (move.from === "bar") s.bar[who]--;
  else {
    const p = s.points[move.from];
    p.count--;
    if (p.count === 0) p.owner = null;
  }
  if (move.to === "off") {
    s.off[who]++;
  } else {
    const p = s.points[move.to];
    if (p.owner === other(who) && p.count === 1) {
      // ヒット: 相手のブロットをバーへ
      s.bar[other(who)]++;
      p.owner = who;
      p.count = 1;
    } else {
      p.owner = who;
      p.count++;
    }
  }
  return s;
}

export function applySequence(s: BgState, who: BgOwner, seq: BgMove[]): BgState {
  let cur = s;
  for (const m of seq) cur = applyMove(cur, who, m);
  return cur;
}

/**
 * 出目に対する合法手シーケンス（最大まで目を使うものだけ）。
 * ゾロ目は4回分。片方の目しか使えない場合は大きい目を優先する。
 */
export function legalSequences(s: BgState, who: BgOwner, dice: [number, number]): BgMove[][] {
  const diceList = dice[0] === dice[1] ? [dice[0], dice[0], dice[0], dice[0]] : [dice[0], dice[1]];
  const results: BgMove[][] = [];
  function rec(state: BgState, left: number[], acc: BgMove[]): void {
    if (left.length === 0) {
      results.push(acc);
      return;
    }
    const triedDice = new Set<number>();
    let any = false;
    for (const die of left) {
      if (triedDice.has(die)) continue;
      triedDice.add(die);
      for (const move of singleMoves(state, who, die)) {
        any = true;
        const nextLeft = left.slice();
        nextLeft.splice(nextLeft.indexOf(die), 1);
        rec(applyMove(state, who, move), nextLeft, [...acc, move]);
      }
    }
    if (!any) results.push(acc);
  }
  rec(s, diceList, []);
  const maxLen = Math.max(...results.map((r) => r.length));
  let filtered = results.filter((r) => r.length === maxLen);
  // 片方の目しか使えず、両方の目が単独では使えた場合は大きい目だけ残す
  if (maxLen === 1 && dice[0] !== dice[1]) {
    const canUse = (d: number) => singleMoves(s, who, d).length > 0;
    if (canUse(dice[0]) && canUse(dice[1])) {
      const hi = Math.max(dice[0], dice[1]);
      filtered = filtered.filter((r) => r[0].die === hi);
    }
  }
  return filtered;
}

/** ピップ数（ゴールまでの残り距離の合計） */
export function pipCount(s: BgState, who: BgOwner): number {
  let pips = s.bar[who] * 25;
  for (let i = 0; i < 24; i++) {
    const p = s.points[i];
    if (p.owner !== who) continue;
    pips += p.count * (who === "player" ? i + 1 : 24 - i);
  }
  return pips;
}

export function isWon(s: BgState, who: BgOwner): boolean {
  return s.off[who] === 15;
}

/** 駒の総数チェック用（ポイント+バー+オフ） */
export function totalCheckers(s: BgState, who: BgOwner): number {
  let n = s.bar[who] + s.off[who];
  for (const p of s.points) if (p.owner === who) n += p.count;
  return n;
}

function stateKey(s: BgState): string {
  let k = s.bar.player + "," + s.bar.cpu + "," + s.off.player + "," + s.off.cpu + "|";
  for (const p of s.points) k += (p.owner ? (p.owner === "player" ? "P" : "C") + p.count : ".") + ",";
  return k;
}

/** CPU の局面評価（who 視点、大きいほど有利） */
export function evaluate(s: BgState, who: BgOwner): number {
  const opp = other(who);
  let score = 0;
  score += s.off[who] * 30;
  score -= pipCount(s, who);
  score += s.bar[opp] * 20;
  score -= s.bar[who] * 20;
  // 自ホーム内のメイドポイントは守りに効く
  const [lo, hi] = homeRange(who);
  for (let i = lo; i <= hi; i++) {
    const p = s.points[i];
    if (p.owner === who && p.count >= 2) score += 4;
  }
  return score;
}

/** 相手が次ターンに自ブロットを叩ける危険度（大きいほど危険） */
function blotDanger(s: BgState, who: BgOwner): number {
  const opp = other(who);
  let danger = 0;
  for (let i = 0; i < 24; i++) {
    const p = s.points[i];
    if (p.owner !== who || p.count !== 1) continue;
    // 相手がバーにいる場合は侵入位置から叩けるか
    // 通常は相手駒から距離 1〜6 にあれば1つの目で叩かれる可能性がある
    let threatened = false;
    if (s.bar[opp] > 0) {
      const entry = opp === "player" ? 24 - i : i + 1; // 侵入に必要な目
      if (entry >= 1 && entry <= 6) threatened = true;
    }
    for (let j = 0; j < 24 && !threatened; j++) {
      const q = s.points[j];
      if (q.owner !== opp || q.count === 0) continue;
      const dist = opp === "player" ? j - i : i - j;
      if (dist >= 1 && dist <= 6) threatened = true;
    }
    if (threatened) danger += 6;
  }
  return danger;
}

/** CPU の手選択。level: 0 ランダム / 1 貪欲 / 2 先読み評価 */
export function chooseCpuSequence(
  s: BgState, dice: [number, number], level: 0 | 1 | 2, rng: () => number = Math.random
): BgMove[] {
  const seqs = legalSequences(s, "cpu", dice);
  if (seqs.length === 0) return [];
  if (level === 0) {
    // ランダム寄り: ただしヒットできる手があれば半分の確率で拾う
    const hitting = seqs.filter((seq) => seq.some((m) => m.hit));
    if (hitting.length && rng() < 0.5) {
      return hitting[Math.floor(rng() * hitting.length)];
    }
    return seqs[Math.floor(rng() * seqs.length)];
  }
  // 結果局面で重複を除いて評価する
  const seen = new Map<string, { seq: BgMove[]; score: number }>();
  for (const seq of seqs) {
    const after = applySequence(s, "cpu", seq);
    const key = stateKey(after);
    let score = evaluate(after, "cpu");
    score += seq.filter((m) => m.hit).length * 10;
    if (level === 2) {
      score -= blotDanger(after, "cpu");
      // 相手のピップを増やす（バー送り）以外の間接効果として
      // 相手がバーにいる間は追加で有利に数える
      if (after.bar.player > 0) score += 5;
    }
    const prev = seen.get(key);
    if (!prev || score > prev.score) seen.set(key, { seq, score });
  }
  let best: { seq: BgMove[]; score: number } | null = null;
  for (const v of seen.values()) {
    if (!best || v.score > best.score) best = v;
  }
  return best!.seq;
}
