// Circuit ロジック（UI 非依存の純粋モジュール）
// ルール: 配線ピースを持つタイルを90°回転させ、電源から全タイルに通電し、
// 余った端子が無ければクリア。
// 生成: 盤面に全域木（ネットワーク）を引いてピース形を決め、各タイルを
// ランダム回転させるので、必ず解が存在する（全タイル回転0が解）。
// モード: 通常（盤面の縁で止まる）とラップ（上下左右がトーラス状に
// 繋がる。生成・判定とも隣接を剰余で扱う）がある。
// 通常モードの生成は、次数上限（最大3）＋T字数上限付きのフロンティア
// 成長で木を作り、論理ソルバーで測った「推論だけで確定できる割合」が
// 難易度の目標ティアに近づくよう、辺の付け替え変異の山登りで調整する
// 方式（詳細は generateNetworkNormal のコメント参照）。電源は既定で
// 盤面中央だが、オプションでランダムなセルを起点にすることもできる。
// ラップモードの生成は従来の重み付き Prim 法のまま。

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
   ラップ用: 重み付きランダム化 Prim 法。フロンティアのセルを一様に
   選び、接続先の木側セルは「次数が高いほど選ばれやすい」重みで選ぶ
   ため、分岐（T字・十字）と末端の多い、密度の高い木になる。さらに、
   葉をまっすぐ伸ばす接続（直線化する接続）は重みを下げ、長い直線
   ランや単調な蛇行を抑える。 */
function generateNetworkPrim(size: number, rng: Rng, wrap: boolean): number[] {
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

/* ---------- 通常モード生成（フロンティア成長＋論理ソルバー＋山登り） ---------- */

/* 盤面中央セルのインデックス（盤面サイズは奇数前提） */
function centerIndex(size: number): number {
  return (size >> 1) * size + (size >> 1);
}

/* T字（次数3）セルの上限: 全セル数に対する割合で難易度別に決める */
const T_JUNCTION_RATIO: Record<number, number> = { 5: 0.2, 7: 0.22, 9: 0.25 };
export function tJunctionCap(size: number): number {
  const ratio = T_JUNCTION_RATIO[size] ?? 0.25;
  return Math.floor(size * size * ratio);
}

/* フロンティア成長: 起点セル（既定は中央）から木を育てる。次数は最大3
   （十字なし）、次数3セルの数は tCap 以下に抑える。行き詰まったら
   null を返す（呼び出し側で再試行する）。接続候補は一様ランダムに選ぶ */
function growTreeCapped(size: number, rng: Rng, tCap: number, startIdx: number): number[] | null {
  const total = size * size;
  const mask = new Array<number>(total).fill(0);
  const inTree = new Array<boolean>(total).fill(false);
  inTree[startIdx] = true;
  let inCount = 1;
  let tCount = 0;
  while (inCount < total) {
    const cands: { f: number; t: number; d: number }[] = [];
    for (let f = 0; f < total; f++) {
      if (inTree[f]) continue;
      const fx = f % size, fy = Math.floor(f / size);
      for (let d = 0; d < 4; d++) {
        const nx = fx + DIRS[d].dx, ny = fy + DIRS[d].dy;
        if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
        const t = ny * size + nx;
        if (!inTree[t]) continue;
        const degT = popcount(mask[t]);
        if (degT >= 3) continue; // 次数上限3
        if (degT === 2 && tCount >= tCap) continue; // 接続するとT字が増える
        cands.push({ f, t, d });
      }
    }
    if (!cands.length) return null;
    const c = cands[Math.floor(rng() * cands.length)];
    mask[c.f] |= DIRS[c.d].bit;
    mask[c.t] |= DIRS[opp(c.d)].bit;
    if (popcount(mask[c.t]) === 3) tCount++;
    inTree[c.f] = true;
    inCount++;
  }
  return mask;
}

/* 論理ソルバー: 回転が未知の盤面に対し、局所制約の伝播だけで各タイルの
   向きがどこまで確定できるかを測り、確定したセルの割合（0〜1）を返す。
   使う制約は2つだけ: (1) 盤端では盤外方向に端子を出せない、
   (2) 隣り合うセル同士で端子の有無が一致しなければならない。
   各セルについて「ありうる向きの集合」を持ち、ある方向の端子の有無が
   全候補で一致したら、その情報を隣接セルの候補の絞り込みに使う。
   これを変化がなくなるまで繰り返す。正解の向きはどの制約でも除外
   されない（健全な推論のみ）ので、解のある盤面で候補が空になることは
   ない。接続性（電源から届くか）は使わない純粋な局所推論。 */
export function logicDeterminedRatio(base: number[], size: number): number {
  const total = size * size;
  const cands: Set<number>[] = base.map((m) => {
    const s = new Set<number>();
    for (let r = 0; r < 4; r++) s.add(rotMask(m, r));
    return s;
  });
  const filterCell = (i: number, keep: (m: number) => boolean): boolean => {
    let changed = false;
    for (const m of [...cands[i]]) {
      if (!keep(m)) { cands[i].delete(m); changed = true; }
    }
    return changed;
  };
  /* (1) 盤端制約 */
  for (let i = 0; i < total; i++) {
    const x = i % size, y = Math.floor(i / size);
    for (let d = 0; d < 4; d++) {
      const nx = x + DIRS[d].dx, ny = y + DIRS[d].dy;
      if (nx < 0 || ny < 0 || nx >= size || ny >= size) {
        filterCell(i, (m) => !(m & DIRS[d].bit));
      }
    }
  }
  /* (2) 隣接整合の伝播 */
  let changed = true;
  while (changed) {
    changed = false;
    for (let i = 0; i < total; i++) {
      if (cands[i].size === 0) continue;
      const x = i % size, y = Math.floor(i / size);
      for (let d = 0; d < 4; d++) {
        const nx = x + DIRS[d].dx, ny = y + DIRS[d].dy;
        if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
        const ni = ny * size + nx;
        let all = true, none = true;
        for (const m of cands[i]) {
          if (m & DIRS[d].bit) none = false; else all = false;
        }
        if (!all && !none) continue;
        const need = all ? 1 : 0;
        if (filterCell(ni, (m) => ((m & DIRS[opp(d)].bit) ? 1 : 0) === need)) changed = true;
      }
    }
  }
  let determined = 0;
  for (const s of cands) if (s.size === 1) determined++;
  return determined / total;
}

/* 難易度ティア: 論理ソルバーで確定できる割合の目標。
   かんたん（5×5）は推論でほぼ解ける、ふつう（7×7）は中程度、
   むずかしい（9×9）は推論だけでは解き切れない割合が高い */
const LOGIC_TARGET: Record<number, number> = { 5: 1.0, 7: 0.7, 9: 0.45 };
export function logicTargetRatio(size: number): number {
  return LOGIC_TARGET[size] ?? 0.7;
}
const LOGIC_TOLERANCE: Record<number, number> = { 5: 0.001, 7: 0.04, 9: 0.04 };
const CLIMB_ITER_CAP: Record<number, number> = { 5: 400, 7: 1500, 9: 1500 };
const CLIMB_STALL_LIMIT = 60; // 連続不採用がこの回数に達したら多様化ジャンプ

function countTJunctions(mask: number[]): number {
  let n = 0;
  for (const m of mask) if (popcount(m) === 3) n++;
  return n;
}

function dirBetween(size: number, u: number, v: number): number {
  const ux = u % size, uy = Math.floor(u / size);
  const vx = v % size, vy = Math.floor(v / size);
  for (let d = 0; d < 4; d++) {
    if (ux + DIRS[d].dx === vx && uy + DIRS[d].dy === vy) return d;
  }
  return -1;
}

/* 辺の付け替え変異: ランダムな辺を1つ外すと木が2成分に分かれるので、
   成分間を繋ぐ別の辺を1つ足して木に戻す。次数上限3とT字上限を守る
   変異だけを許す。付け替え先が無ければ null */
function mutateTreeOnce(base: number[], size: number, rng: Rng, tCap: number): number[] | null {
  const total = size * size;
  const edges: [number, number][] = [];
  for (let i = 0; i < total; i++) {
    const x = i % size, y = Math.floor(i / size);
    for (const d of [1, 2]) { // 東・南だけ見て各辺を一度だけ数える
      if (!(base[i] & DIRS[d].bit)) continue;
      edges.push([i, (y + DIRS[d].dy) * size + (x + DIRS[d].dx)]);
    }
  }
  if (!edges.length) return null;
  const [u, v] = edges[Math.floor(rng() * edges.length)];
  /* 辺 (u,v) を除いた u 側の成分と、除去後の次数 */
  const degAfter = base.map((m, i) => popcount(m) - (i === u || i === v ? 1 : 0));
  const comp = new Set<number>([u]);
  const stack = [u];
  while (stack.length) {
    const cur = stack.pop()!;
    const cx = cur % size, cy = Math.floor(cur / size);
    for (let d = 0; d < 4; d++) {
      if (!(base[cur] & DIRS[d].bit)) continue;
      const ni = (cy + DIRS[d].dy) * size + (cx + DIRS[d].dx);
      if ((cur === u && ni === v) || (cur === v && ni === u)) continue;
      if (!comp.has(ni)) { comp.add(ni); stack.push(ni); }
    }
  }
  if (comp.size === total) return null; // 木の辺は必ず橋なので起きないはず
  /* 除去時点のT字数（u・v の次数変化を反映） */
  let tNow = countTJunctions(base);
  for (const i of [u, v]) {
    if (popcount(base[i]) === 3) tNow--;
    if (degAfter[i] === 3) tNow++;
  }
  const cands: { a: number; b: number; d: number }[] = [];
  for (const a of comp) {
    const ax = a % size, ay = Math.floor(a / size);
    for (let d = 0; d < 4; d++) {
      const nx = ax + DIRS[d].dx, ny = ay + DIRS[d].dy;
      if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
      const b = ny * size + nx;
      if (comp.has(b)) continue;
      if (a === u && b === v) continue; // 元の辺そのものは付け替えにならない
      if (degAfter[a] >= 3 || degAfter[b] >= 3) continue;
      let tAdd = 0;
      if (degAfter[a] === 2) tAdd++;
      if (degAfter[b] === 2) tAdd++;
      if (tNow + tAdd > tCap) continue;
      cands.push({ a, b, d });
    }
  }
  if (!cands.length) return null;
  const c = cands[Math.floor(rng() * cands.length)];
  const next = base.slice();
  const duv = dirBetween(size, u, v);
  next[u] &= ~DIRS[duv].bit;
  next[v] &= ~DIRS[opp(duv)].bit;
  next[c.a] |= DIRS[c.d].bit;
  next[c.b] |= DIRS[opp(c.d)].bit;
  return next;
}

/* 通常モードの生成本体: フロンティア成長で木を作り、論理ソルバーの
   確定割合が難易度ティアに近づくよう辺の付け替え変異で山登りする。
   採用条件は「目標との距離が縮む変異のみ」。連続不採用が続いたら
   無条件変異を数回まとめて適用する多様化ジャンプで停滞を抜ける
   （ジャンプ先が現状より大きく悪化する場合は受け入れない）。
   反復上限に達したら、その時点の最良（＝現在値）を返すフォールバック */
export function generateNetworkNormal(
  size: number,
  rng: Rng = Math.random,
  startIdx: number = centerIndex(size)
): number[] {
  const tCap = tJunctionCap(size);
  let grown: number[] | null = null;
  for (let att = 0; att < 100 && !grown; att++) grown = growTreeCapped(size, rng, tCap, startIdx);
  if (!grown) {
    /* 成長が繰り返し行き詰まる場合の保険: T字上限を外して再試行し、
       それでも駄目ならラップと共通の Prim 法（可解性は保たれる） */
    for (let att = 0; att < 100 && !grown; att++) grown = growTreeCapped(size, rng, size * size, startIdx);
    if (!grown) return generateNetworkPrim(size, rng, false);
  }
  let base: number[] = grown;
  const target = logicTargetRatio(size);
  const tol = LOGIC_TOLERANCE[size] ?? 0.04;
  const iterCap = CLIMB_ITER_CAP[size] ?? 1000;
  let score = logicDeterminedRatio(base, size);
  let dist = Math.abs(score - target);
  let stall = 0;
  for (let it = 0; it < iterCap && dist > tol; it++) {
    const mutated = mutateTreeOnce(base, size, rng, tCap);
    if (!mutated) continue;
    const s2 = logicDeterminedRatio(mutated, size);
    const d2 = Math.abs(s2 - target);
    if (d2 < dist) {
      base = mutated; score = s2; dist = d2; stall = 0;
    } else if (++stall >= CLIMB_STALL_LIMIT) {
      let jumped: number[] = base;
      for (let k = 0; k < 3; k++) {
        const m2 = mutateTreeOnce(jumped, size, rng, tCap);
        if (m2) jumped = m2;
      }
      const sj = logicDeterminedRatio(jumped, size);
      const dj = Math.abs(sj - target);
      if (dj < dist + 0.15) { base = jumped; score = sj; dist = dj; }
      stall = 0;
    }
  }
  return base;
}

/* 全域木を生成して各セルの「正解の接続マスク」を返す。
   通常モードは新方式（generateNetworkNormal）、ラップは Prim 法。
   startIdx は通常モードの成長起点（電源位置）。省略時は盤面中央 */
export function generateNetwork(size: number, rng: Rng = Math.random, wrap = false, startIdx?: number): number[] {
  if (wrap) return generateNetworkPrim(size, rng, true);
  return generateNetworkNormal(size, rng, startIdx);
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
  /* 通常モードで電源をランダムなセルに置く。true のときは選ばれた
     セルを起点に生成し、そのセルが電源になる。省略時は false で
     電源は盤面中央に固定。ラップモードでは無効（従来どおり葉から選択） */
  randomStart?: boolean;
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
  let source: number;
  let base: number[];
  if (wrap) {
    base = generateNetwork(size, rng, wrap);
    /* ラップ: 電源は端子（葉）セルのどれか（従来どおり） */
    const leaves: number[] = [];
    for (let i = 0; i < base.length; i++) {
      if (popcount(base[i]) === 1) leaves.push(i);
    }
    source = leaves[Math.floor(rng() * leaves.length)];
  } else {
    /* 通常: 電源は既定で盤面中央に固定（次数は1〜3のいずれもありうる）。
       randomStart のときは生成前にランダムなセルを起点として選び、
       そのセルから成長させて電源にする */
    source = opts.randomStart ? Math.floor(rng() * size * size) : centerIndex(size);
    base = generateNetwork(size, rng, wrap, source);
  }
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
     UI では切り替え時に新しいパズルを生成して即時反映する */
  ltLights: boolean;
  /* スタート位置（電源）をランダムにする。false のときは盤面中央に
     固定（従来動作）。生成に効く設定で、UI では切り替え時に新しい
     パズルを生成して即時反映する。通常モードのみ有効
     （ラップは従来どおり葉から選択） */
  randomStart: boolean;
}

export const DEFAULT_CIRCUIT_OPTIONS: CircuitOptions = {
  showTimer: true,
  animateRotation: true,
  ltLights: true,
  randomStart: false,
};
