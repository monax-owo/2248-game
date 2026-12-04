// 麻雀ソリティア ロジック（UI 非依存の純粋モジュール）
// 同種の「フリーな」牌ペアを消していくパズル。
// フリー条件: 上に重なる牌がなく、左右どちらかが空いている。
// 生成は「完成配置から実際に取り除ける順で外していく逆生成」で、
// その取り除き順をそのまま解法として使えるため解可能性が保証される。
export interface MjDifficulty {
  id: string;
  label: string;
  /** 配置矩形の列挙 [x, y, w, h, z] */
  rects: [number, number, number, number, number][];
}

export const MJ_DIFFICULTIES: MjDifficulty[] = [
  {
    id: "easy", label: "かんたん 小さい配置",
    rects: [
      [0, 0, 8, 5, 0],
      [2, 1, 4, 3, 1],
    ],
  },
  {
    id: "normal", label: "ふつう 3段積み",
    rects: [
      [0, 0, 10, 6, 0],
      [2, 1, 6, 4, 1],
      [4, 2, 2, 2, 2],
    ],
  },
  {
    id: "hard", label: "むずかしい 大きい配置",
    rects: [
      [0, 0, 12, 7, 0],
      [2, 1, 8, 5, 1],
      [4, 2, 4, 3, 2],
      [5, 3, 2, 1, 3],
    ],
  },
];

/* 牌の種類ラベル（萬子・筒子・索子・字牌）。index が種類ID。 */
const NUM = ["一", "二", "三", "四", "五", "六", "七", "八", "九"];
export const MJ_KIND_LABELS: string[] = [
  ...NUM.map((n) => n + "萬"),
  ...NUM.map((n) => n + "筒"),
  ...NUM.map((n) => n + "索"),
  "東", "南", "西", "北", "白", "發", "中",
];
export const MJ_KIND_COUNT = MJ_KIND_LABELS.length; // 34

export interface MjTile {
  id: number;
  x: number;
  y: number;
  z: number;
  kind: number;
}

export interface MjGame {
  tiles: MjTile[];
  cols: number;
  rows: number;
  /** 生成時に使った取り除き順（[idA, idB] の列）。解法として再生可能。 */
  solution: [number, number][];
}

function key(x: number, y: number, z: number): string {
  return x + "," + y + "," + z;
}

/* 矩形群からスロット一覧を作る。重なりは1つにまとめる。 */
export function buildSlots(d: MjDifficulty): { x: number; y: number; z: number }[] {
  const seen = new Set<string>();
  const slots: { x: number; y: number; z: number }[] = [];
  for (const [x0, y0, w, h, z] of d.rects) {
    for (let y = y0; y < y0 + h; y++) {
      for (let x = x0; x < x0 + w; x++) {
        const k = key(x, y, z);
        if (seen.has(k)) continue;
        seen.add(k);
        slots.push({ x, y, z });
      }
    }
  }
  // 偶数にする（ペアで消すため）。末尾を落としても解可能性の検証は生成側で行う。
  if (slots.length % 2 === 1) slots.pop();
  return slots;
}

/**
 * 占有集合の中でフリーなスロットを返す。
 * フリー = 上 (z+1, 同x,y) が空き、かつ 左右 (x±1, 同y,z) のどちらかが空き。
 */
export function freeSlots(
  occupied: ReadonlySet<string>,
  slots: { x: number; y: number; z: number }[],
): { x: number; y: number; z: number }[] {
  const out: { x: number; y: number; z: number }[] = [];
  for (const s of slots) {
    if (!occupied.has(key(s.x, s.y, s.z))) continue;
    if (occupied.has(key(s.x, s.y, s.z + 1))) continue;
    const left = occupied.has(key(s.x - 1, s.y, s.z));
    const right = occupied.has(key(s.x + 1, s.y, s.z));
    if (left && right) continue;
    out.push(s);
  }
  return out;
}

/**
 * 逆生成: 全スロット占有からフリーなペアをランダムに外していき、
 * すべて外せたら、その順序でペアに種類を割り当てて配置を返す。
 * 外しきれなければ null（呼び出し側で再試行）。
 */
export function generateGame(d: MjDifficulty, rng: () => number = Math.random): MjGame | null {
  const slots = buildSlots(d);
  const occupied = new Set(slots.map((s) => key(s.x, s.y, s.z)));
  const removalOrder: { x: number; y: number; z: number }[][] = [];
  const pool = slots.slice();
  while (occupied.size > 0) {
    const free = freeSlots(occupied, pool);
    if (free.length < 2) return null;
    const picked: { x: number; y: number; z: number }[] = [];
    const cand = free.slice();
    for (let i = 0; i < 2; i++) {
      const idx = Math.floor(rng() * cand.length);
      picked.push(cand[idx]);
      cand.splice(idx, 1);
    }
    for (const p of picked) occupied.delete(key(p.x, p.y, p.z));
    removalOrder.push(picked);
  }
  // ペアごとに種類を割り当て、タイル化する
  const tiles: MjTile[] = [];
  const solution: [number, number][] = [];
  let id = 0;
  const idByKey = new Map<string, number>();
  for (const s of slots) idByKey.set(key(s.x, s.y, s.z), id++);
  for (const pair of removalOrder) {
    const kind = Math.floor(rng() * MJ_KIND_COUNT);
    const ids: number[] = [];
    for (const p of pair) {
      const tid = idByKey.get(key(p.x, p.y, p.z))!;
      tiles.push({ id: tid, x: p.x, y: p.y, z: p.z, kind });
      ids.push(tid);
    }
    solution.push([ids[0], ids[1]]);
  }
  tiles.sort((a, b) => a.id - b.id);
  let cols = 0;
  let rows = 0;
  for (const s of slots) {
    cols = Math.max(cols, s.x + 1);
    rows = Math.max(rows, s.y + 1);
  }
  return { tiles, cols, rows, solution };
}

/* 再試行つき生成（通常は数回で成功する） */
export function generateGameRetry(d: MjDifficulty, rng: () => number = Math.random, tries = 200): MjGame {
  for (let i = 0; i < tries; i++) {
    const g = generateGame(d, rng);
    if (g) return g;
  }
  throw new Error("mahjong: generation failed");
}

/* 現在の盤面でフリーな牌の id 集合 */
export function freeTileIds(tiles: readonly MjTile[], removed: ReadonlySet<number>): Set<number> {
  const alive = tiles.filter((t) => !removed.has(t.id));
  const occupied = new Set(alive.map((t) => key(t.x, t.y, t.z)));
  const free = freeSlots(occupied, alive);
  const freeKeys = new Set(free.map((s) => key(s.x, s.y, s.z)));
  const out = new Set<number>();
  for (const t of alive) if (freeKeys.has(key(t.x, t.y, t.z))) out.add(t.id);
  return out;
}

/* 消せるペア一覧（同種で両方フリーな組） */
export function availablePairs(tiles: readonly MjTile[], removed: ReadonlySet<number>): [number, number][] {
  const free = freeTileIds(tiles, removed);
  const byKind = new Map<number, number[]>();
  for (const t of tiles) {
    if (!free.has(t.id)) continue;
    const arr = byKind.get(t.kind) ?? [];
    arr.push(t.id);
    byKind.set(t.kind, arr);
  }
  const pairs: [number, number][] = [];
  for (const arr of byKind.values()) {
    for (let i = 0; i + 1 < arr.length; i += 2) pairs.push([arr[i], arr[i + 1]]);
  }
  return pairs;
}

/* ヒント: 消せるペアを1つ返す。なければ null。 */
export function findHint(tiles: readonly MjTile[], removed: ReadonlySet<number>): [number, number] | null {
  const pairs = availablePairs(tiles, removed);
  return pairs.length > 0 ? pairs[0] : null;
}

/* 手詰まり判定（牌が残っているのに消せるペアがない） */
export function isStuck(tiles: readonly MjTile[], removed: ReadonlySet<number>): boolean {
  if (removed.size >= tiles.length) return false;
  return availablePairs(tiles, removed).length === 0;
}
