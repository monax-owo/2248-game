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

/* 直線形（南北 or 東西）のマスクか */
export function isStraightMask(mask: number): boolean {
  return mask === 0b0101 || mask === 0b1010;
}

/* 全域木をランダム生成し、各セルの「正解の接続マスク」を返す。
   wrap のときはトーラス上の全域木（辺が縁をまたいでよい）になる。
   生成は重み付きランダム化 Prim 法: フロンティアのセルを一様に選び、
   接続先の木側セルは「次数が高いほど選ばれやすい」重みで選ぶため、
   分岐（T字・十字）と末端の多い、密度の高い木になる。さらに、
   葉をまっすぐ伸ばす接続（直線化する接続）は重みを下げ、
   長い直線ランや単調な蛇行を抑える。旧方式（DFS 系の深さ優先）
   と比べ T字割合・末端数ともに大きく増える（計測値はテストと
   変更履歴を参照）。 */
export function generateNetwork(size: number, rng: Rng = Math.random, wrap = false): number[] {
  const total = size * size;
  const mask = new Array<number>(total).fill(0);
  const inTree = new Array<boolean>(total).fill(false);
  const start = Math.floor(rng() * total);
  inTree[start] = true;
  /* フロンティア: 未接続セル → 隣接する木側セルへの接続候補 */
  const frontier = new Map<number, { from: number; dir: number }[]>();
  const addFrontier = (idx: number): void => {
    const x = idx % size, y = Math.floor(idx / size);
    const conns: { from: number; dir: number }[] = [];
    for (let d = 0; d < 4; d++) {
      const nb = neighborCoord(size, x, y, d, wrap);
      if (!nb) continue;
      const ni = nb.ny * size + nb.nx;
      if (inTree[ni]) conns.push({ from: ni, dir: d });
    }
    if (conns.length) frontier.set(idx, conns);
    else frontier.delete(idx);
  };
  const refreshAround = (idx: number): void => {
    const x = idx % size, y = Math.floor(idx / size);
    for (let d = 0; d < 4; d++) {
      const nb = neighborCoord(size, x, y, d, wrap);
      if (!nb) continue;
      const ni = nb.ny * size + nb.nx;
      if (!inTree[ni]) addFrontier(ni);
    }
  };
  refreshAround(start);
  let inCount = 1;
  while (inCount < total) {
    const keys = [...frontier.keys()];
    if (!keys.length) break;
    const pickIdx = keys[Math.floor(rng() * keys.length)];
    const conns = frontier.get(pickIdx)!;
    /* 接続先の重み: 木側セルの次数が高いほど大きい（分岐を促す）。
       葉（次数1）を同方向に伸ばすと直線になるので、その接続は弱める */
    const weights = conns.map((c) => {
      const deg = popcount(mask[c.from]);
      let w = 1 + 0.7 * (deg - 1);
      if (deg === 1) {
        const onlyDir = [0, 1, 2, 3].find((d) => (mask[c.from] & DIRS[d].bit) !== 0)!;
        if (opp(c.dir) === onlyDir) w *= 0.35;
      }
      return w;
    });
    const sum = weights.reduce((a, b) => a + b, 0);
    let r = rng() * sum;
    let ci = 0;
    while (ci < weights.length - 1 && r > weights[ci]) { r -= weights[ci]; ci++; }
    const c = conns[ci];
    mask[pickIdx] |= DIRS[c.dir].bit;
    mask[c.from] |= DIRS[opp(c.dir)].bit;
    inTree[pickIdx] = true;
    inCount++;
    frontier.delete(pickIdx);
    refreshAround(pickIdx);
  }
  return mask;
}

/* ライト割り当て: 末端（次数1）と分岐（次数3・4）は常にライト。
   角（次数2の L字）は盤面サイズで決まる確率でライトにする
   （大きい盤面ほど密度が上がる）。直線（次数2）はライトにしない。
   ltLights が false のときは L字・T字（分岐・十字含む）にはライトを
   付けず、末端の丸ライトのみにする（オプション「L字・T字ライト」OFF） */
export function cornerLightProbability(size: number): number {
  if (size <= 5) return 0.2;
  if (size <= 7) return 0.3;
  return 0.4;
}

export function assignLights(base: number[], size: number, rng: Rng = Math.random, ltLights = true): boolean[] {
  const pCorner = cornerLightProbability(size);
  return base.map((m) => {
    const pc = popcount(m);
    if (pc === 1) return true;
    if (!ltLights) return false;
    if (pc >= 3) return true;
    if (pc === 2 && !isStraightMask(m)) return rng() < pCorner;
    return false;
  });
}

export interface CircuitPuzzle {
  base: number[];   // 正解マスク
  rot: number[];    // 現在の回転 (0-3)
  source: number;   // 電源セルのインデックス
  /* ライト（丸マーカー）を持つセル。省略時は末端のみ（旧仕様）として扱う */
  lights?: boolean[];
  /* ロックタイル（回転0で固定され回転不可）。省略時はロックなし */
  locked?: boolean[];
}

export interface CreatePuzzleOptions {
  /* ロックタイル数（0 = ロックなし）。ロックは回転0で固定する */
  lockCount?: number;
  /* L字・T字ライト（分岐・十字・角のライト）。false で末端のみ。
     省略時は true（従来動作） */
  ltLights?: boolean;
}

/* ロックタイル数の標準値: 全タイルの約12% */
export function lockTileCount(size: number): number {
  return Math.max(1, Math.round(size * size * 0.12));
}

export function createPuzzle(
  size: number,
  rng: Rng = Math.random,
  wrap = false,
  opts: CreatePuzzleOptions = {}
): CircuitPuzzle {
  const base = generateNetwork(size, rng, wrap);
  /* 電源は端子（葉）セルのどれか */
  const leaves: number[] = [];
  for (let i = 0; i < base.length; i++) {
    if (popcount(base[i]) === 1) leaves.push(i);
  }
  const source = leaves[Math.floor(rng() * leaves.length)];
  const rot = base.map(() => Math.floor(rng() * 4));
  const lights = assignLights(base, size, rng, opts.ltLights ?? true);
  const locked = new Array<boolean>(base.length).fill(false);
  const puzzle: CircuitPuzzle = { base, rot, source, lights, locked };
  /* 偶然そろってしまったら1つずらす */
  if (evaluate(size, puzzle, wrap).solved) {
    const j = (source + 1) % rot.length;
    rot[j] = (rot[j] + 1) % 4;
  }
  /* ロックタイル: 電源以外の次数2・3のセルから選び、回転0で固定する。
     回転0は正解の向きなので可解性は変わらない */
  const lockCount = opts.lockCount ?? 0;
  if (lockCount > 0) {
    const candidates: number[] = [];
    for (let i = 0; i < base.length; i++) {
      const pc = popcount(base[i]);
      if (i !== source && (pc === 2 || pc === 3)) candidates.push(i);
    }
    /* Fisher-Yates でシャッフルして先頭から選ぶ */
    for (let i = candidates.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
    }
    for (const idx of candidates.slice(0, lockCount)) {
      locked[idx] = true;
      rot[idx] = 0;
    }
    /* ロックで偶然そろってしまったら、ロックされていないセルを1つずらす */
    if (evaluate(size, puzzle, wrap).solved) {
      const j = rot.findIndex((_, i) => !locked[i] && i !== source);
      if (j >= 0) rot[j] = (rot[j] + 1) % 4;
    }
  }
  return puzzle;
}

/* パズルのライト一覧（省略時は末端のみをライトとする旧仕様） */
export function puzzleLights(p: CircuitPuzzle): boolean[] {
  return p.lights ?? p.base.map((m) => popcount(m) === 1);
}

/* 初期回転から全タイル回転0に戻すのに必要な最小タップ数の合計。
   1タップで +90° なので、回転 r のタイルは (4 - r) % 4 タップ要る。
   ロックタイルは回転0固定なので 0 として数える */
export function minMovesToSolve(p: CircuitPuzzle): number {
  let sum = 0;
  for (let i = 0; i < p.rot.length; i++) {
    if (p.locked?.[i]) continue;
    sum += (4 - p.rot[i]) % 4;
  }
  return sum;
}

export function currentMask(p: CircuitPuzzle, i: number): number {
  return rotMask(p.base[i], p.rot[i]);
}

export interface CircuitEval {
  powered: boolean[];
  poweredCount: number;
  solved: boolean;
  /* 点灯ライト数（通電セルにあるライト）と全ライト数 */
  litLights: number;
  totalLights: number;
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
  const lights = puzzleLights(p);
  let litLights = 0;
  let totalLights = 0;
  for (let i = 0; i < total; i++) {
    if (!lights[i]) continue;
    totalLights++;
    if (powered[i]) litLights++;
  }
  return { powered, poweredCount: count, solved: count === total && !dangling, litLights, totalLights };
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

/* ---------- ルールバリアント（通常ルールと排他選択。モードと併用可） ---------- */
export type CircuitRuleId = "normal" | "time" | "moves" | "lock";

export interface CircuitRule {
  id: CircuitRuleId;
  label: string;
}

export const CIRCUIT_RULES: CircuitRule[] = [
  { id: "normal", label: "通常" },
  { id: "time", label: "タイムアタック" },
  { id: "moves", label: "手数制限" },
  { id: "lock", label: "ロックタイル" },
];

/* 記録キー: 通常ルールは従来キー（"7" / "7w"）をそのまま使い、
   他ルールは "-time" などのサフィックスで分ける（例 "7-time", "7w-lock"） */
export function circuitRuleStatsKey(size: number, wrap: boolean, rule: CircuitRuleId): string {
  const base = circuitStatsKey(size, wrap);
  return rule === "normal" ? base : base + "-" + rule;
}

/* タイムアタックの制限時間（秒）: タイル数 × 4 秒
   （5×5=100秒 / 7×7=196秒 / 9×9=324秒） */
export function timeLimitSeconds(size: number): number {
  return size * size * 4;
}

/* 手数制限の上限: 最小手数（初期回転を全て戻すタップ数）に
   50% の余裕と最低 10 手の余裕を加えた、到達可能な値 */
export function moveLimitFor(minMoves: number): number {
  return minMoves + Math.max(10, Math.ceil(minMoves * 0.5));
}

/* 制限判定（純粋関数） */
export function isTimeUp(elapsedSec: number, limitSec: number): boolean {
  return elapsedSec >= limitSec;
}
export function isMovesExceeded(moves: number, limit: number): boolean {
  return moves > limit;
}

/* オプション（難易度・モード・ルールと独立した表示設定） */
export interface CircuitOptions {
  showTimer: boolean;
  animateRotation: boolean;
  /* L字・T字ライト（分岐・十字・角にもライトを付ける）。生成に効く設定で、
     次に生成するパズルから適用される */
  ltLights: boolean;
}

export const DEFAULT_CIRCUIT_OPTIONS: CircuitOptions = {
  showTimer: true,
  animateRotation: true,
  ltLights: true,
};
