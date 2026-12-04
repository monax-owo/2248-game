// ペグソリティア ロジック（UI 非依存の純粋モジュール）
// 7×7 の英国盤面（四隅 2×2 は無効）。ペグが隣のペグを跳び越えて
// 空きマスに着地すると、跳び越えられたペグが取り除かれる。
// 最後の1個を目指す。
// かんたん/ふつう は「1個から逆向きに手を戻す」生成法で解可能性を保証し、
// むずかしい は古典的な全面配置（中央空き）＋検証済みの解を用いる。
export const PS_SIZE = 7;

export interface PsDifficulty {
  id: string;
  label: string;
  /** 生成モードのときの初期ペグ数。standard のときは null */
  pegs: number | null;
}

export const PS_DIFFICULTIES: PsDifficulty[] = [
  { id: "easy", label: "かんたん ペグ8個", pegs: 8 },
  { id: "normal", label: "ふつう ペグ16個", pegs: 16 },
  { id: "hard", label: "むずかしい 英国盤面", pegs: null },
];

export const CENTER = 3 * PS_SIZE + 3; // 中央マスの index

/* そのマスが盤面として有効か（四隅 2×2 は無効） */
export function isValidCell(idx: number): boolean {
  const x = idx % PS_SIZE, y = Math.floor(idx / PS_SIZE);
  return !((x < 2 || x > 4) && (y < 2 || y > 4));
}

export const VALID_CELLS: number[] = (() => {
  const out: number[] = [];
  for (let i = 0; i < PS_SIZE * PS_SIZE; i++) if (isValidCell(i)) out.push(i);
  return out;
})();

export interface PsMove {
  from: number;
  over: number;
  to: number;
}

const DIRS = [1, -1, PS_SIZE, -PS_SIZE];

function step(idx: number, dir: number): number | null {
  const x = idx % PS_SIZE, y = Math.floor(idx / PS_SIZE);
  if (dir === 1 && x >= PS_SIZE - 1) return null;
  if (dir === -1 && x <= 0) return null;
  if (dir === PS_SIZE && y >= PS_SIZE - 1) return null;
  if (dir === -PS_SIZE && y <= 0) return null;
  const next = idx + dir;
  return isValidCell(next) ? next : null;
}

/* 現在の状態で可能なすべての手 */
export function legalMoves(state: boolean[]): PsMove[] {
  const moves: PsMove[] = [];
  for (const from of VALID_CELLS) {
    if (!state[from]) continue;
    for (const dir of DIRS) {
      const over = step(from, dir);
      if (over == null || !state[over]) continue;
      const to = step(over, dir);
      if (to == null || state[to]) continue;
      moves.push({ from, over, to });
    }
  }
  return moves;
}

export function isLegalMove(state: boolean[], move: PsMove): boolean {
  return (
    isValidCell(move.from) && isValidCell(move.over) && isValidCell(move.to) &&
    state[move.from] === true && state[move.over] === true && state[move.to] === false &&
    legalMoves(state).some(
      (m) => m.from === move.from && m.over === move.over && m.to === move.to,
    )
  );
}

/* 手を適用した新しい状態を返す（不正な手は例外） */
export function applyMove(state: boolean[], move: PsMove): boolean[] {
  if (!isLegalMove(state, move)) throw new Error("illegal move");
  const next = state.slice();
  next[move.from] = false;
  next[move.over] = false;
  next[move.to] = true;
  return next;
}

export function countPegs(state: boolean[]): number {
  return state.filter(Boolean).length;
}

export function hasMoves(state: boolean[]): boolean {
  return legalMoves(state).length > 0;
}

/* 英国盤面の初期配置（中央だけ空き） */
export function standardBoard(): boolean[] {
  const state = new Array<boolean>(PS_SIZE * PS_SIZE).fill(false);
  for (const i of VALID_CELLS) state[i] = true;
  state[CENTER] = false;
  return state;
}

/* 英国盤面の検証済み解（[from, over, to] の座標 [x,y] 列）。
   テストで再生して最後に中央へ1個残ることを確認している。 */
const STANDARD_SOLUTION_XY: [number, number][][] = [
  [[3, 1], [3, 2], [3, 3]], [[1, 2], [2, 2], [3, 2]], [[2, 0], [2, 1], [2, 2]],
  [[3, 3], [3, 2], [3, 1]], [[1, 3], [2, 3], [3, 3]], [[3, 0], [3, 1], [3, 2]],
  [[2, 5], [2, 4], [2, 3]], [[3, 3], [2, 3], [1, 3]], [[0, 3], [1, 3], [2, 3]],
  [[0, 4], [1, 4], [2, 4]], [[3, 2], [2, 2], [1, 2]], [[5, 2], [4, 2], [3, 2]],
  [[4, 0], [4, 1], [4, 2]], [[0, 2], [1, 2], [2, 2]], [[3, 2], [4, 2], [5, 2]],
  [[6, 2], [5, 2], [4, 2]], [[4, 3], [4, 2], [4, 1]], [[6, 3], [5, 3], [4, 3]],
  [[4, 4], [4, 3], [4, 2]], [[4, 1], [4, 2], [4, 3]], [[6, 4], [5, 4], [4, 4]],
  [[3, 4], [4, 4], [5, 4]], [[4, 6], [4, 5], [4, 4]], [[4, 3], [4, 4], [4, 5]],
  [[2, 6], [3, 6], [4, 6]], [[4, 6], [4, 5], [4, 4]], [[5, 4], [4, 4], [3, 4]],
  [[3, 4], [2, 4], [1, 4]], [[2, 2], [2, 3], [2, 4]], [[1, 4], [2, 4], [3, 4]],
  [[3, 5], [3, 4], [3, 3]],
];

export const STANDARD_SOLUTION: PsMove[] = STANDARD_SOLUTION_XY.map(([f, o, t]) => ({
  from: f[1] * PS_SIZE + f[0],
  over: o[1] * PS_SIZE + o[0],
  to: t[1] * PS_SIZE + t[0],
}));

export interface PsPuzzle {
  state: boolean[];
  solution: PsMove[]; // この通りに進めれば最後の1個にできる
}

/* 逆生成: 中央の1個から「逆向きの跳躍」を pegs-1 回適用して初期配置を作る。
   生成過程を逆にたどる手順がそのまま解になるため、解可能性が保証される。 */
export function generate(pegs: number, rng: () => number = Math.random): PsPuzzle {
  for (let attempt = 0; attempt < 200; attempt++) {
    const state = new Array<boolean>(PS_SIZE * PS_SIZE).fill(false);
    state[CENTER] = true;
    const reversed: PsMove[] = []; // 逆手（forward に読み替えると解になる）
    let ok = true;
    while (countPegs(state) < pegs) {
      // 可能な逆手を列挙: ペグ c に対し、隣 b が空き、その先 a も空き
      const options: PsMove[] = [];
      for (const c of VALID_CELLS) {
        if (!state[c]) continue;
        for (const dir of DIRS) {
          const b = step(c, dir);
          if (b == null || state[b]) continue;
          const a = step(b, dir);
          if (a == null || state[a]) continue;
          options.push({ from: a, over: b, to: c });
        }
      }
      if (options.length === 0) { ok = false; break; }
      const pick = options[Math.floor(rng() * options.length)];
      state[pick.from] = true;
      state[pick.over] = true;
      state[pick.to] = false;
      reversed.push(pick);
    }
    if (ok) {
      return { state, solution: reversed.slice().reverse() };
    }
  }
  // フォールバック（到達しない想定）: 標準盤面
  return { state: standardBoard(), solution: STANDARD_SOLUTION };
}

/* DFS ソルバ（テストでの独立検証用）。解手順か null を返す。
   探索ノード数の上限を超えたら null（未確定）として打ち切る。 */
export function solve(state: boolean[], nodeLimit = 2_000_000): PsMove[] | null {
  const losers = new Set<string>();
  let nodes = 0;
  const key = (s: boolean[]) => s.map((v) => (v ? "1" : "0")).join("");
  const dfs = (s: boolean[]): PsMove[] | null => {
    if (countPegs(s) === 1) return [];
    if (nodes++ > nodeLimit) return null;
    const k = key(s);
    if (losers.has(k)) return null;
    for (const m of legalMoves(s)) {
      const rest = dfs(applyMove(s, m));
      if (rest !== null) return [m, ...rest];
    }
    losers.add(k);
    return null;
  };
  return dfs(state.slice());
}
