// ライツアウト ロジック（UI 非依存の純粋モジュール）
// セルを押すと、パターンで決まる範囲のセルが反転する。全消灯でクリア。
//
// 設計参考: Simon Tatham's Portable Puzzle Collection の「Flip」
// （MIT ライセンス。docs/THIRD-PARTY-NOTICES.md 参照）。
// Flip の一般化（反転範囲を行列として扱う発想、ランダムな反転パターン、
// GF(2) ソルバーによる最小解の算出）を設計レベルで取り入れ、
// 実装はこのコードベース向けに独自に書いたもの。
// quiet-grid（GPL）からはコードを一切流用していない（同名系ゲーム自体が無い）。
export interface LoDifficulty {
  id: string;
  label: string;
  size: number;
  /** 生成パズルの最小手数（後述のソルバーで計算した真の最短手数）が収まる帯 */
  minBand: [number, number];
}

export const LO_DIFFICULTIES: LoDifficulty[] = [
  { id: "easy", label: "かんたん 3×3", size: 3, minBand: [3, 5] },
  { id: "normal", label: "ふつう 4×4", size: 4, minBand: [5, 8] },
  { id: "hard", label: "むずかしい 5×5", size: 5, minBand: [7, 11] },
];

/** 反転パターンの種類。cross = 自分＋上下左右、random = マスごとにランダムな形 */
export type LoPatternType = "cross" | "random";

/**
 * 反転パターン: pattern[i] は「セル i を押したときに反転するセル番号の
 * ソート済み配列」。どのパターンでも自分自身は必ず含む。
 */
export type LoPattern = number[][];

/* ================================================================
 * 基本操作
 * ================================================================ */

/* idx のセルと上下左右を反転した新しい状態を返す（クロスパターン専用の従来関数） */
export function toggleCell(state: boolean[], size: number, idx: number): boolean[] {
  const next = state.slice();
  const x = idx % size, y = Math.floor(idx / size);
  const flip = (i: number) => { next[i] = !next[i]; };
  flip(idx);
  if (x > 0) flip(idx - 1);
  if (x < size - 1) flip(idx + 1);
  if (y > 0) flip(idx - size);
  if (y < size - 1) flip(idx + size);
  return next;
}

/* 押し手順（セル番号の列）を適用する（クロスパターン専用） */
export function applyPresses(state: boolean[], size: number, presses: number[]): boolean[] {
  let cur = state;
  for (const p of presses) cur = toggleCell(cur, size, p);
  return cur;
}

/* パターンに従って idx を押した新しい状態を返す */
export function toggleByPattern(state: boolean[], pattern: LoPattern, idx: number): boolean[] {
  const next = state.slice();
  for (const t of pattern[idx]) next[t] = !next[t];
  return next;
}

/* パターンに従って押し手順を適用する */
export function applyPatternPresses(state: boolean[], pattern: LoPattern, presses: number[]): boolean[] {
  let cur = state;
  for (const p of presses) cur = toggleByPattern(cur, pattern, p);
  return cur;
}

export function isSolved(state: boolean[]): boolean {
  return state.every((v) => !v);
}

export function litCount(state: boolean[]): number {
  return state.filter(Boolean).length;
}

/* ================================================================
 * パターンの構築
 * ================================================================ */

/** クロスパターン（自分＋上下左右） */
export function crossPattern(size: number): LoPattern {
  const n = size * size;
  const pattern: LoPattern = [];
  for (let i = 0; i < n; i++) {
    const x = i % size, y = Math.floor(i / size);
    const cells = [i];
    if (x > 0) cells.push(i - 1);
    if (x < size - 1) cells.push(i + 1);
    if (y > 0) cells.push(i - size);
    if (y < size - 1) cells.push(i + size);
    pattern.push(cells.sort((a, b) => a - b));
  }
  return pattern;
}

/**
 * ランダムパターン（Flip の RANDOM 行列の設計を独自実装したもの）。
 * - 各マスの反転範囲は「自分を含む連結した形」になるよう、
 *   既存の範囲に隣接するセルを少しずつ付け足して育てる。
 * - 付け足す候補は「そのセルを反転させるマスの数が少ないもの」→
 *   「現在の範囲が小さいマス」の順に優先し、同点はランダムに選ぶことで、
 *   どのセルもほぼ同数のマスから反転されるようバランスを取る。
 * - 反転範囲の総セル数はクロスパターンと同数にそろえる。
 * - 2つのマスの反転範囲が完全に一致する行列は不採用として作り直す。
 */
export function randomPattern(size: number, rng: () => number = Math.random): LoPattern {
  const n = size * size;
  // クロスパターンの総セル数（= 各行の長さの合計）
  const crossTotal = crossPattern(size).reduce((s, row) => s + row.length, 0);
  const extra = crossTotal - n; // 自分自身の分を除いた付け足し回数
  const key = (cells: number[]) => cells.join(",");

  for (let attempt = 0; attempt < 100; attempt++) {
    const sets: Set<number>[] = Array.from({ length: n }, (_, i) => new Set([i]));
    const coverage = new Array<number>(n).fill(1); // そのセルを反転させるマスの数
    const sizes = new Array<number>(n).fill(1);    // そのマスの反転範囲の大きさ

    for (let step = 0; step < extra; step++) {
      // 候補: (マス c, 追加セル a)。a は c の現在の範囲に隣接し、範囲外のもの
      let bestCov = Infinity, bestSize = Infinity;
      const scored: { c: number; a: number }[] = [];
      for (let c = 0; c < n; c++) {
        const cand = new Set<number>();
        for (const cell of sets[c]) {
          const x = cell % size, y = Math.floor(cell / size);
          if (x > 0) cand.add(cell - 1);
          if (x < size - 1) cand.add(cell + 1);
          if (y > 0) cand.add(cell - size);
          if (y < size - 1) cand.add(cell + size);
        }
        for (const a of cand) {
          if (sets[c].has(a)) continue;
          const cov = coverage[a], sz = sizes[c];
          if (cov < bestCov || (cov === bestCov && sz < bestSize)) {
            bestCov = cov; bestSize = sz;
            scored.length = 0;
            scored.push({ c, a });
          } else if (cov === bestCov && sz === bestSize) {
            scored.push({ c, a });
          }
        }
      }
      if (scored.length === 0) break; // これ以上付け足せない（通常は到達しない）
      const pick = scored[Math.floor(rng() * scored.length)];
      sets[pick.c].add(pick.a);
      coverage[pick.a]++;
      sizes[pick.c]++;
    }

    const pattern = sets.map((s) => [...s].sort((a, b) => a - b));
    // 反転範囲が完全に一致するマスの組があれば不採用
    const seen = new Set<string>();
    let dup = false;
    for (const row of pattern) {
      const k = key(row);
      if (seen.has(k)) { dup = true; break; }
      seen.add(k);
    }
    if (!dup) return pattern;
  }
  // フォールバック（到達しない想定）: クロスを返す
  return crossPattern(size);
}

/* ================================================================
 * GF(2) ソルバー: 最小手数の解を求める
 * ================================================================ */

/**
 * パターンと現在の状態から、全消灯にするための最小手数の押し手順を求める。
 * GF(2) 上の連立方程式を Gauss-Jordan 消去で解き、自由変数の全組合せから
 * 最も手数の少ない解を選ぶ（Flip のソルバーと同じ考え方）。
 * 解が存在しない場合と、自由変数が多すぎて列挙できない場合は null。
 */
export function solveMin(pattern: LoPattern, state: boolean[]): number[] | null {
  const n = pattern.length;
  // 増行列: 行 = セル t、列 = 押すマス p（p が t を反転させるなら 1）、末尾 = state[t]
  const rows: number[][] = [];
  for (let t = 0; t < n; t++) {
    const row = new Array<number>(n + 1).fill(0);
    row[n] = state[t] ? 1 : 0;
    rows.push(row);
  }
  for (let p = 0; p < n; p++) {
    for (const t of pattern[p]) rows[t][p] = 1;
  }
  // Gauss-Jordan 消去
  const where = new Array<number>(n).fill(-1);
  let r = 0;
  for (let c = 0; c < n && r < n; c++) {
    let sel = -1;
    for (let i = r; i < n; i++) if (rows[i][c]) { sel = i; break; }
    if (sel === -1) continue;
    [rows[r], rows[sel]] = [rows[sel], rows[r]];
    where[c] = r;
    for (let i = 0; i < n; i++) {
      if (i !== r && rows[i][c]) {
        for (let j = c; j <= n; j++) rows[i][j] ^= rows[r][j];
      }
    }
    r++;
  }
  // 矛盾行（0 = 1）があれば解なし
  for (let i = 0; i < n; i++) {
    let zero = true;
    for (let j = 0; j < n; j++) if (rows[i][j]) { zero = false; break; }
    if (zero && rows[i][n]) return null;
  }
  const free: number[] = [];
  for (let c = 0; c < n; c++) if (where[c] === -1) free.push(c);
  if (free.length > 16) return null; // 列挙上限（このゲームの規模では到達しない想定）
  let best: number[] | null = null;
  for (let mask = 0; mask < (1 << free.length); mask++) {
    const x = new Array<number>(n).fill(0);
    free.forEach((c, k) => { x[c] = (mask >> k) & 1; });
    for (let c = 0; c < n; c++) {
      if (where[c] === -1) continue;
      const row = rows[where[c]];
      let v = row[n];
      for (let j = 0; j < n; j++) if (j !== c && row[j] && x[j]) v ^= 1;
      x[c] = v;
    }
    const presses: number[] = [];
    x.forEach((v, i) => { if (v) presses.push(i); });
    if (best === null || presses.length < best.length) best = presses;
  }
  return best;
}

/* ================================================================
 * 生成
 * ================================================================ */

export interface LoPuzzle {
  state: boolean[];
  pattern: LoPattern;
  /** 最小手数の解（この通りに押せば最短で解ける） */
  solution: number[];
  /** 最小手数 = solution.length */
  minMoves: number;
}

/**
 * パズルを生成する。候補を作ってソルバーで最小手数を測り、
 * 難易度の帯 [minBand] に収まるものだけを採用する（最大 200 回試行し、
 * 収まらなければ帯に最も近い候補を使う）。
 * - クロス: ランダムなマスの集合を押した盤面を候補にする。
 * - ランダム: パターンを作り直したうえで、各マスを 1/2 の確率で押した
 *   盤面を候補にする（Flip の生成と同じく、可解な盤面だけが得られる）。
 */
export function generate(
  size: number,
  patternType: LoPatternType,
  minBand: [number, number],
  rng: () => number = Math.random,
): LoPuzzle {
  const n = size * size;
  const empty = () => new Array<boolean>(n).fill(false);
  let bestEffort: LoPuzzle | null = null;
  let bestDist = Infinity;

  // パターンは最大10回まで作り直し、各パターンで候補を最大50回試す
  for (let pAttempt = 0; pAttempt < 10; pAttempt++) {
    const pattern = patternType === "cross" ? crossPattern(size) : randomPattern(size, rng);
    for (let attempt = 0; attempt < 50; attempt++) {
      let presses: number[];
      if (patternType === "cross") {
        const count = minBand[0] + Math.floor(rng() * (minBand[1] + 5 - minBand[0]));
        const chosen = new Set<number>();
        while (chosen.size < Math.min(count, n)) chosen.add(Math.floor(rng() * n));
        presses = [...chosen];
      } else {
        presses = [];
        for (let i = 0; i < n; i++) if (rng() < 0.5) presses.push(i);
      }
      const state = applyPatternPresses(empty(), pattern, presses);
      if (isSolved(state) || litCount(state) < 2) continue;
      const solution = solveMin(pattern, state);
      if (solution === null) continue;
      const puzzle: LoPuzzle = { state, pattern, solution, minMoves: solution.length };
      if (solution.length >= minBand[0] && solution.length <= minBand[1]) return puzzle;
      const dist = solution.length < minBand[0]
        ? minBand[0] - solution.length
        : solution.length - minBand[1];
      if (dist < bestDist) { bestDist = dist; bestEffort = puzzle; }
    }
  }
  if (bestEffort) return bestEffort;
  // フォールバック（到達しない想定）: クロスで隅を押した盤面
  const pattern = crossPattern(size);
  const state = applyPatternPresses(empty(), pattern, [0]);
  const solution = solveMin(pattern, state) ?? [0];
  return { state, pattern, solution, minMoves: solution.length };
}
