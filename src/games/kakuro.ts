// カックロ ロジック（UI 非依存の純粋モジュール）
// 黒マスのヒント（縦・横の合計）に合うよう、白マスに 1〜9 を
// 同じラン（連続区間）内で重複なく入れる。
// 生成は「完成盤をランダムに作る → ヒント化 → 解が一意になるまで
// 数字を少しずつ開示（ギブン化）する」方式で、一意解を保証する。
export interface KakuroDifficulty {
  id: string;
  label: string;
  /** 盤面の一辺 */
  size: number;
  /** 一意化のあとに追加で開示するマス数（易しいほど多い） */
  extraGivens: number;
}

export const KK_DIFFICULTIES: KakuroDifficulty[] = [
  { id: "easy", label: "かんたん（4×4）", size: 4, extraGivens: 3 },
  { id: "normal", label: "ふつう（5×5）", size: 5, extraGivens: 1 },
  { id: "hard", label: "むずかしい（6×6）", size: 6, extraGivens: 0 },
];

// 白マス配置マスク（X=黒, .=白）。白マスは必ず縦横両方のランに属する。
const MASKS: Record<number, string[]> = {
  4: [
    "XXXX",
    "X...",
    "X...",
    "X...",
  ],
  5: [
    "XXXXX",
    "X....",
    "X....",
    "X....",
    "X....",
  ],
  6: [
    "XXXXXX",
    "X.....",
    "X.....",
    "XXXXXX",
    "X..X..",
    "X..X..",
  ],
};

export interface KakuroRun {
  dir: "across" | "down";
  /** ランを構成する白マス [row, col] */
  cells: [number, number][];
  /** ヒント合計 */
  sum: number;
  /** ヒントが書かれている黒マス [row, col] */
  clueCell: [number, number];
}

export interface KakuroPuzzle {
  size: number;
  white: boolean[][];
  /** 黒マスに書かれた縦ヒント（そのマスの下ラン合計）。0=なし */
  downClue: number[][];
  /** 黒マスに書かれた横ヒント（そのマスの右ラン合計）。0=なし */
  acrossClue: number[][];
  /** 完成解（黒マスは0） */
  solution: number[][];
  /** 最初から開示されている白マス */
  given: boolean[][];
  runs: KakuroRun[];
}

function buildRuns(white: boolean[][], size: number): KakuroRun[] {
  const runs: KakuroRun[] = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (!white[r][c]) continue;
      // 横ランの開始マス
      if (c === 0 || !white[r][c - 1]) {
        const cells: [number, number][] = [];
        for (let cc = c; cc < size && white[r][cc]; cc++) cells.push([r, cc]);
        if (cells.length >= 2) runs.push({ dir: "across", cells, sum: 0, clueCell: [r, c - 1] });
      }
      // 縦ランの開始マス
      if (r === 0 || !white[r - 1][c]) {
        const cells: [number, number][] = [];
        for (let rr = r; rr < size && white[rr][c]; rr++) cells.push([rr, c]);
        if (cells.length >= 2) runs.push({ dir: "down", cells, sum: 0, clueCell: [r - 1, c] });
      }
    }
  }
  return runs;
}

/** ラン内重複だけを制約に完成盤をランダム生成する */
function fillSolution(
  white: boolean[][], size: number, runs: KakuroRun[], rng: () => number
): number[][] | null {
  const sol: number[][] = Array.from({ length: size }, () => Array(size).fill(0));
  const cells: [number, number][] = [];
  for (let r = 0; r < size; r++)
    for (let c = 0; c < size; c++) if (white[r][c]) cells.push([r, c]);
  const runsOf = new Map<string, KakuroRun[]>();
  for (const run of runs) {
    for (const [r, c] of run.cells) {
      const k = r + "," + c;
      if (!runsOf.has(k)) runsOf.set(k, []);
      runsOf.get(k)!.push(run);
    }
  }
  function bt(i: number): boolean {
    if (i === cells.length) return true;
    const [r, c] = cells[i];
    const myRuns = runsOf.get(r + "," + c)!;
    const used = new Set<number>();
    for (const run of myRuns) {
      for (const [rr, cc] of run.cells) if (sol[rr][cc] !== 0) used.add(sol[rr][cc]);
    }
    const digits = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((d) => !used.has(d));
    for (let j = digits.length - 1; j > 0; j--) {
      const k = Math.floor(rng() * (j + 1));
      [digits[j], digits[k]] = [digits[k], digits[j]];
    }
    for (const d of digits) {
      sol[r][c] = d;
      if (bt(i + 1)) return true;
      sol[r][c] = 0;
    }
    return false;
  }
  return bt(0) ? sol : null;
}

/**
 * ヒントとギブンを満たす解の数を数える（limit で打ち切り）。
 * values はギブン反映済みの初期盤（0=空き）。
 */
export function countSolutions(
  white: boolean[][], runs: KakuroRun[], initial: number[][], limit = 2
): number {
  const size = white.length;
  const values: number[][] = initial.map((row) => row.slice());
  const cells: [number, number][] = [];
  for (let r = 0; r < size; r++)
    for (let c = 0; c < size; c++) if (white[r][c] && values[r][c] === 0) cells.push([r, c]);
  const runsOf = new Map<string, KakuroRun[]>();
  for (const run of runs) {
    for (const [r, c] of run.cells) {
      const k = r + "," + c;
      if (!runsOf.has(k)) runsOf.set(k, []);
      runsOf.get(k)!.push(run);
    }
  }

  function runFeasible(run: KakuroRun, placedR: number, placedC: number, d: number): boolean {
    let sum = 0;
    let empty = 0;
    const used = new Set<number>();
    for (const [r, c] of run.cells) {
      if (r === placedR && c === placedC) { sum += d; used.add(d); }
      else if (values[r][c] !== 0) { sum += values[r][c]; used.add(values[r][c]); }
      else empty++;
    }
    if (empty === 0) return sum === run.sum;
    // 残りマスに入れられる最小・最大で枝刈り
    const avail: number[] = [];
    for (let x = 1; x <= 9; x++) if (!used.has(x)) avail.push(x);
    if (avail.length < empty) return false;
    let minAdd = 0, maxAdd = 0;
    for (let i = 0; i < empty; i++) {
      minAdd += avail[i];
      maxAdd += avail[avail.length - 1 - i];
    }
    return sum + minAdd <= run.sum && run.sum <= sum + maxAdd;
  }

  let count = 0;
  function bt(): void {
    if (count >= limit) return;
    // 未入力マスの中で候補が最も少ないものを選ぶ（MRV）
    let bestIdx = -1;
    let bestCands: number[] | null = null;
    for (let i = 0; i < cells.length; i++) {
      const [r, c] = cells[i];
      if (values[r][c] !== 0) continue;
      const used = new Set<number>();
      for (const run of runsOf.get(r + "," + c)!) {
        for (const [rr, cc] of run.cells) if (values[rr][cc] !== 0) used.add(values[rr][cc]);
      }
      const cands: number[] = [];
      for (let d = 1; d <= 9; d++) {
        if (used.has(d)) continue;
        let ok = true;
        for (const run of runsOf.get(r + "," + c)!) {
          if (!runFeasible(run, r, c, d)) { ok = false; break; }
        }
        if (ok) cands.push(d);
      }
      if (cands.length === 0) return;
      if (!bestCands || cands.length < bestCands.length) {
        bestIdx = i;
        bestCands = cands;
        if (cands.length === 1) break;
      }
    }
    if (bestIdx === -1) { count++; return; }
    const [r, c] = cells[bestIdx];
    for (const d of bestCands!) {
      values[r][c] = d;
      bt();
      values[r][c] = 0;
      if (count >= limit) return;
    }
  }
  bt();
  return count;
}

/** パズルを生成する（一意解保証）。失敗時は null */
export function generateKakuro(
  diff: KakuroDifficulty, rng: () => number = Math.random
): KakuroPuzzle | null {
  const size = diff.size;
  const mask = MASKS[size];
  if (!mask) return null;
  const white: boolean[][] = mask.map((row) => row.split("").map((ch) => ch === "."));
  const runs = buildRuns(white, size);

  for (let attempt = 0; attempt < 40; attempt++) {
    const solution = fillSolution(white, size, runs, rng);
    if (!solution) continue;
    for (const run of runs) {
      run.sum = run.cells.reduce((acc, [r, c]) => acc + solution[r][c], 0);
    }
    const given: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));
    const initial = (): number[][] =>
      solution.map((row, r) => row.map((v, c) => (given[r][c] ? v : 0)));

    // 一意になるまでランダムにギブンを追加
    const whites: [number, number][] = [];
    for (let r = 0; r < size; r++)
      for (let c = 0; c < size; c++) if (white[r][c]) whites.push([r, c]);
    let guard = 0;
    while (countSolutions(white, runs, initial(), 2) !== 1 && guard++ < whites.length + 2) {
      const candidates = whites.filter(([r, c]) => !given[r][c]);
      if (!candidates.length) break;
      const [r, c] = candidates[Math.floor(rng() * candidates.length)];
      given[r][c] = true;
    }
    if (countSolutions(white, runs, initial(), 2) !== 1) continue;
    // 易しい難易度では追加のギブンを開示（解の一意性は保たれる）
    for (let n = 0; n < diff.extraGivens; n++) {
      const candidates = whites.filter(([r, c]) => !given[r][c]);
      if (!candidates.length) break;
      const [r, c] = candidates[Math.floor(rng() * candidates.length)];
      given[r][c] = true;
    }

    const downClue: number[][] = Array.from({ length: size }, () => Array(size).fill(0));
    const acrossClue: number[][] = Array.from({ length: size }, () => Array(size).fill(0));
    for (const run of runs) {
      const [cr, cc] = run.clueCell;
      if (cr < 0 || cc < 0) continue;
      if (run.dir === "down") downClue[cr][cc] = run.sum;
      else acrossClue[cr][cc] = run.sum;
    }
    // ランの sum は参照共有を避けて複製して返す
    const finalRuns = runs.map((run) => ({ ...run, cells: run.cells.map((x) => [...x] as [number, number]) }));
    return { size, white, downClue, acrossClue, solution, given, runs: finalRuns };
  }
  return null;
}

/** 競合している白マスの集合（"r,c" 形式）を返す */
export function kakuroConflicts(puzzle: KakuroPuzzle, values: number[][]): Set<string> {
  const bad = new Set<string>();
  for (const run of puzzle.runs) {
    const seen = new Map<number, [number, number]>();
    let sum = 0;
    let filled = 0;
    for (const [r, c] of run.cells) {
      const v = values[r][c];
      if (v === 0) continue;
      filled++;
      sum += v;
      if (seen.has(v)) {
        bad.add(r + "," + c);
        const [pr, pc] = seen.get(v)!;
        bad.add(pr + "," + pc);
      } else {
        seen.set(v, [r, c]);
      }
    }
    const over = sum > run.sum;
    const wrongTotal = filled === run.cells.length && sum !== run.sum;
    const closedEarly = filled < run.cells.length && sum >= run.sum;
    if (over || wrongTotal || closedEarly) {
      for (const [r, c] of run.cells) if (values[r][c] !== 0) bad.add(r + "," + c);
    }
  }
  return bad;
}

/** 全部埋まって競合がなければクリア */
export function isKakuroSolved(puzzle: KakuroPuzzle, values: number[][]): boolean {
  for (let r = 0; r < puzzle.size; r++) {
    for (let c = 0; c < puzzle.size; c++) {
      if (puzzle.white[r][c] && values[r][c] === 0) return false;
    }
  }
  return kakuroConflicts(puzzle, values).size === 0;
}

/** 空きマスの数 */
export function kakuroEmptyCount(puzzle: KakuroPuzzle, values: number[][]): number {
  let n = 0;
  for (let r = 0; r < puzzle.size; r++)
    for (let c = 0; c < puzzle.size; c++)
      if (puzzle.white[r][c] && values[r][c] === 0) n++;
  return n;
}
