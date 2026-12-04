// タングラム ロジック（UI 非依存の純粋モジュール）
// 7つのピース（大三角×2・中三角・小三角×2・正方形・平行四辺形）を
// シルエットに合わせる。座標系は一辺4の正方形を基準とする。
// パズルの解配置は、正方形の解剖配置から一部のピースを辺の外側へ
// 反射させて作ってあり、ピース同士が重ならず全面を覆うことが
// テストで検証される（多角形の交差面積と面積合計）。
export type Pt = [number, number];

export interface TgPiece {
  id: string;
  name: string;
  /** 重心を原点とした頂点 */
  verts: Pt[];
}

export interface TgTransform {
  cx: number;
  cy: number;
  /** 度（45の倍数） */
  rot: number;
  flip: boolean;
}

function centroidOf(verts: Pt[]): Pt {
  let x = 0, y = 0;
  for (const v of verts) { x += v[0]; y += v[1]; }
  return [x / verts.length, y / verts.length];
}

function toLocal(verts: Pt[]): Pt[] {
  const [cx, cy] = centroidOf(verts);
  return verts.map(([x, y]) => [x - cx, y - cy]);
}

/* 正方形 (0,0)-(4,4) の解剖配置（絶対座標） */
const CANONICAL: Record<string, Pt[]> = {
  large1: [[0, 0], [4, 0], [2, 2]],
  large2: [[0, 0], [0, 4], [2, 2]],
  medium: [[4, 2], [4, 4], [2, 4]],
  small1: [[0, 4], [1, 3], [2, 4]],
  square: [[2, 2], [3, 3], [2, 4], [1, 3]],
  small2: [[2, 2], [3, 3], [3, 1]],
  para: [[4, 0], [4, 2], [3, 3], [3, 1]],
};

const PIECE_NAMES: Record<string, string> = {
  large1: "大三角1",
  large2: "大三角2",
  medium: "中三角",
  small1: "小三角1",
  square: "正方形",
  small2: "小三角2",
  para: "平行四辺形",
};

export const TG_PIECES: TgPiece[] = Object.keys(CANONICAL).map((id) => ({
  id,
  name: PIECE_NAMES[id],
  verts: toLocal(CANONICAL[id]),
}));

export function pieceById(id: string): TgPiece {
  return TG_PIECES.find((p) => p.id === id)!;
}

/** ローカル頂点に変換（反転→回転→平行移動）を適用する */
export function transformVerts(piece: TgPiece, t: TgTransform): Pt[] {
  const rad = (t.rot * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return piece.verts.map(([x, y]) => {
    const fx = t.flip ? -x : x;
    return [fx * cos - y * sin + t.cx, fx * sin + y * cos + t.cy];
  });
}

export function polygonArea(verts: Pt[]): number {
  let sum = 0;
  for (let i = 0; i < verts.length; i++) {
    const [x1, y1] = verts[i];
    const [x2, y2] = verts[(i + 1) % verts.length];
    sum += x1 * y2 - x2 * y1;
  }
  return sum / 2;
}

export function polygonCentroid(verts: Pt[]): Pt {
  return centroidOf(verts);
}

/** 頂点集合として一致するか（順序・開始点不問） */
export function polygonsEqual(a: Pt[], b: Pt[], eps = 0.06): boolean {
  if (a.length !== b.length) return false;
  const used = new Array(b.length).fill(false);
  for (const p of a) {
    let found = -1;
    for (let i = 0; i < b.length; i++) {
      if (used[i]) continue;
      if (Math.abs(p[0] - b[i][0]) <= eps && Math.abs(p[1] - b[i][1]) <= eps) {
        found = i;
        break;
      }
    }
    if (found === -1) return false;
    used[found] = true;
  }
  return true;
}

/** 凸多角形同士の交差面積（Sutherland–Hodgman） */
export function convexIntersectionArea(a: Pt[], b: Pt[]): number {
  const orient = Math.sign(polygonArea(b)) || 1;
  let poly = a.slice();
  for (let i = 0; i < b.length; i++) {
    const p1 = b[i];
    const p2 = b[(i + 1) % b.length];
    const next: Pt[] = [];
    const inside = (p: Pt): boolean => {
      const cross = (p2[0] - p1[0]) * (p[1] - p1[1]) - (p2[1] - p1[1]) * (p[0] - p1[0]);
      return cross * orient >= -1e-9;
    };
    const intersect = (s: Pt, e: Pt): Pt => {
      const d1x = e[0] - s[0], d1y = e[1] - s[1];
      const d2x = p2[0] - p1[0], d2y = p2[1] - p1[1];
      const denom = d1x * d2y - d1y * d2x;
      if (Math.abs(denom) < 1e-12) return e;
      const t = ((p1[0] - s[0]) * d2y - (p1[1] - s[1]) * d2x) / denom;
      return [s[0] + d1x * t, s[1] + d1y * t];
    };
    for (let j = 0; j < poly.length; j++) {
      const cur = poly[j];
      const prev = poly[(j + poly.length - 1) % poly.length];
      const curIn = inside(cur);
      const prevIn = inside(prev);
      if (curIn && !prevIn) next.push(intersect(prev, cur), cur);
      else if (curIn) next.push(cur);
      else if (prevIn) next.push(intersect(prev, cur));
    }
    poly = next;
    if (!poly.length) return 0;
  }
  return Math.abs(polygonArea(poly));
}

/**
 * ピースが解の近くにあれば吸着先の変換を返す。
 * 重心が解の重心から 0.55 以内なら、回転（45°刻み）と反転の
 * 組み合わせの中から解と一致するものを探す。
 */
export function findSnap(piece: TgPiece, t: TgTransform, solution: Pt[]): TgTransform | null {
  const [sx, sy] = polygonCentroid(solution);
  if (Math.hypot(t.cx - sx, t.cy - sy) > 0.55) return null;
  const flips = piece.id === "para" ? [t.flip, !t.flip] : [t.flip, !t.flip];
  for (const flip of flips) {
    for (let rot = 0; rot < 360; rot += 45) {
      const candidate: TgTransform = { cx: sx, cy: sy, rot, flip };
      if (polygonsEqual(transformVerts(piece, candidate), solution)) return candidate;
    }
  }
  return null;
}

export function isSnapped(piece: TgPiece, t: TgTransform, solution: Pt[]): boolean {
  return polygonsEqual(transformVerts(piece, t), solution);
}

/* 解配置: 正方形の解剖配置から、境界辺の外側へピースを反射させた形 */
const FLIP_L1: Pt[] = [[0, 0], [4, 0], [2, -2]];
const FLIP_L2: Pt[] = [[0, 0], [0, 4], [-2, 2]];
const FLIP_M: Pt[] = [[4, 2], [4, 4], [6, 4]];
const FLIP_S1: Pt[] = [[0, 4], [1, 5], [2, 4]];

function solutions(overrides: Partial<Record<string, Pt[]>>): Record<string, Pt[]> {
  const out: Record<string, Pt[]> = { ...CANONICAL };
  for (const k of Object.keys(overrides)) out[k] = overrides[k]!;
  return out;
}

export interface TgPuzzle {
  name: string;
  solutions: Record<string, Pt[]>;
}

export interface TgDifficulty {
  id: string;
  label: string;
  /** ピースの境界線（ガイド）をシルエットに表示するか */
  guide: boolean;
  puzzles: TgPuzzle[];
}

export const TG_DIFFICULTIES: TgDifficulty[] = [
  {
    id: "easy",
    label: "かんたん（ガイド線あり）",
    guide: true,
    puzzles: [
      { name: "第1問", solutions: solutions({ large1: FLIP_L1 }) },
      { name: "第2問", solutions: solutions({ large1: FLIP_L1, small1: FLIP_S1 }) },
    ],
  },
  {
    id: "normal",
    label: "ふつう",
    guide: false,
    puzzles: [
      { name: "第1問", solutions: solutions({ large1: FLIP_L1, medium: FLIP_M }) },
      { name: "第2問", solutions: solutions({ medium: FLIP_M, small1: FLIP_S1 }) },
    ],
  },
  {
    id: "hard",
    label: "むずかしい",
    guide: false,
    puzzles: [
      { name: "第1問", solutions: solutions({ large1: FLIP_L1, large2: FLIP_L2, medium: FLIP_M }) },
      { name: "第2問", solutions: solutions({ large1: FLIP_L1, large2: FLIP_L2, medium: FLIP_M, small1: FLIP_S1 }) },
    ],
  },
];

/** トレイ（開始位置）の変換 */
export const TG_TRAY: Record<string, TgTransform> = {
  large1: { cx: -1.7, cy: 8.8, rot: 0, flip: false },
  large2: { cx: 1.9, cy: 8.8, rot: 0, flip: false },
  medium: { cx: 4.6, cy: 9.6, rot: 0, flip: false },
  square: { cx: 4.6, cy: 7.2, rot: 0, flip: false },
  small1: { cx: 6.9, cy: 7.3, rot: 0, flip: false },
  small2: { cx: 8.9, cy: 7.3, rot: 0, flip: false },
  para: { cx: 7.3, cy: 9.8, rot: 0, flip: false },
};

/** 描画範囲（全パズル＋トレイを含む固定ビュー） */
export const TG_VIEW = { x: -4, y: -3.5, w: 14, h: 15 };
