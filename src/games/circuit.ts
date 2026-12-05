// Circuit ロジック（パズルハブ版から移植。UI 非依存の純粋モジュール）
// ルール: 配線ピースを持つタイルを90°回転させ、電源から全タイルに通電し、
// 余った端子が無ければクリア。
// 生成: 盤面に全域木（ネットワーク）を引いてピース形を決め、各タイルを
// ランダム回転させるので、必ず解が存在する（全タイル回転0が解）。
// モード: 通常（盤面の縁で止まる）とラップ（上下左右がトーラス状に
// 繋がる。生成・判定とも隣接を剰余で扱う）がある。

/* 方向: 0=北 1=東 2=南 3=西。接続は4bitマスクで表す。 */
export const DIRS = [
  { dx: 0, dy: -1, bit: 1 },
  { dx: 1, dy: 0, bit: 2 },
  { dx: 0, dy: 1, bit: 4 },
  { dx: -1, dy: 0, bit: 8 },
] as const;

export function opp(dir: number): number { return (dir + 2) % 4; }

/* タイル回転の表示用キーフレーム（Web Animations API 用）。
   回転状態そのものは 0〜3 に正規化して保持し、表示アニメーションだけを
   「現在角度 → +90°」で毎回前方向に回す。270°→0° の境目でも
   270→360 とアニメーションするので逆回転に見えない（360°≡0°）。 */
export function tapRotationKeyframes(rot: number): { fromDeg: number; toDeg: number } {
  const fromDeg = (((rot % 4) + 4) % 4) * 90;
  return { fromDeg, toDeg: fromDeg + 90 };
}

export function rotMask(mask: number, r: number): number {
  r = ((r % 4) + 4) % 4;
  if (r === 0) return mask;
  return ((mask << r) | (mask >> (4 - r))) & 15;
}

export function popcount(n: number): number {
  let c = 0;
  while (n) { c += n & 1; n >>= 1; }
  return c;
}

export type Rng = () => number;

/* 隣接セルの座標。wrap のときは盤面サイズで剰余を取りトーラス状に繋ぐ */
export function neighborCoord(size: number, x: number, y: number, dir: number, wrap: boolean): { nx: number; ny: number } | null {
  let nx = x + DIRS[dir].dx, ny = y + DIRS[dir].dy;
  if (wrap) {
    nx = ((nx % size) + size) % size;
    ny = ((ny % size) + size) % size;
  } else if (nx < 0 || ny < 0 || nx >= size || ny >= size) {
    return null;
  }
  return { nx, ny };
}

/* 全域木をランダム生成し、各セルの「正解の接続マスク」を返す。
   wrap のときはトーラス上の全域木（辺が縁をまたいでよい）になる */
export function generateNetwork(size: number, rng: Rng = Math.random, wrap = false): number[] {
  const total = size * size;
  const mask = new Array<number>(total).fill(0);
  const visited = new Array<boolean>(total).fill(false);
  const stack = [Math.floor(rng() * total)];
  visited[stack[0]] = true;
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const cx = cur % size, cy = Math.floor(cur / size);
    const options: { dir: number; idx: number }[] = [];
    for (let d = 0; d < 4; d++) {
      const nb = neighborCoord(size, cx, cy, d, wrap);
      if (!nb) continue;
      const ni = nb.ny * size + nb.nx;
      if (!visited[ni]) options.push({ dir: d, idx: ni });
    }
    if (!options.length) { stack.pop(); continue; }
    const pick = options[Math.floor(rng() * options.length)];
    mask[cur] |= DIRS[pick.dir].bit;
    mask[pick.idx] |= DIRS[opp(pick.dir)].bit;
    visited[pick.idx] = true;
    stack.push(pick.idx);
  }
  return mask;
}

export interface CircuitPuzzle {
  base: number[];   // 正解マスク
  rot: number[];    // 現在の回転 (0-3)
  source: number;   // 電源セルのインデックス
}

export function createPuzzle(size: number, rng: Rng = Math.random, wrap = false): CircuitPuzzle {
  const base = generateNetwork(size, rng, wrap);
  /* 電源は端子（葉）セルのどれか */
  const leaves: number[] = [];
  for (let i = 0; i < base.length; i++) {
    if (popcount(base[i]) === 1) leaves.push(i);
  }
  const source = leaves[Math.floor(rng() * leaves.length)];
  const rot = base.map(() => Math.floor(rng() * 4));
  const puzzle: CircuitPuzzle = { base, rot, source };
  /* 偶然そろってしまったら1つずらす */
  if (evaluate(size, puzzle, wrap).solved) {
    const j = (source + 1) % rot.length;
    rot[j] = (rot[j] + 1) % 4;
  }
  return puzzle;
}

export function currentMask(p: CircuitPuzzle, i: number): number {
  return rotMask(p.base[i], p.rot[i]);
}

export interface CircuitEval {
  powered: boolean[];
  poweredCount: number;
  solved: boolean;
}

/* 電源から探索して通電セル集合と、余り端子の有無を返す。
   wrap のときは隣接を剰余で取り、縁をまたいだ端子も接続として扱う
   （盤外への余り端子は wrap では存在しない） */
export function evaluate(size: number, p: CircuitPuzzle, wrap = false): CircuitEval {
  const total = size * size;
  const powered = new Array<boolean>(total).fill(false);
  const queue = [p.source];
  powered[p.source] = true;
  while (queue.length) {
    const cur = queue.shift()!;
    const cx = cur % size, cy = Math.floor(cur / size);
    const m = currentMask(p, cur);
    for (let d = 0; d < 4; d++) {
      if (!(m & DIRS[d].bit)) continue;
      const nb = neighborCoord(size, cx, cy, d, wrap);
      if (!nb) continue;
      const ni = nb.ny * size + nb.nx;
      if (powered[ni]) continue;
      if (currentMask(p, ni) & DIRS[opp(d)].bit) {
        powered[ni] = true;
        queue.push(ni);
      }
    }
  }
  let dangling = false;
  for (let i = 0; i < total && !dangling; i++) {
    const x = i % size, y = Math.floor(i / size);
    const mm = currentMask(p, i);
    for (let dd = 0; dd < 4; dd++) {
      if (!(mm & DIRS[dd].bit)) continue;
      const nb = neighborCoord(size, x, y, dd, wrap);
      if (!nb) { dangling = true; break; }
      const ai = nb.ny * size + nb.nx;
      if (!(currentMask(p, ai) & DIRS[opp(dd)].bit)) { dangling = true; break; }
    }
  }
  let count = 0;
  powered.forEach((on) => { if (on) count++; });
  return { powered, poweredCount: count, solved: count === total && !dangling };
}

export interface CircuitDifficulty {
  id: string;
  label: string;
  size: number;
}

export const CIRCUIT_DIFFICULTIES: CircuitDifficulty[] = [
  { id: "easy", label: "かんたん 5×5", size: 5 },
  { id: "normal", label: "ふつう 7×7", size: 7 },
  { id: "hard", label: "むずかしい 9×9", size: 9 },
];

export interface CircuitMode {
  id: string;
  label: string;
  wrap: boolean;
}

export const CIRCUIT_MODES: CircuitMode[] = [
  { id: "normal", label: "通常", wrap: false },
  { id: "wrap", label: "ラップ（縁が繋がる）", wrap: true },
];

/* 記録のキー。モード別に分けるため、ラップは "7w" のように接尾辞を付ける */
export function circuitStatsKey(size: number, wrap: boolean): string {
  return wrap ? String(size) + "w" : String(size);
}

export interface CircuitSizeStats { plays: number; clears: number; best: number | null; }
export type CircuitStats = Record<string, CircuitSizeStats>;

export function emptySizeStats(): CircuitSizeStats {
  return { plays: 0, clears: 0, best: null };
}
