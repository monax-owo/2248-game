// ラッシュアワー ロジック（UI 非依存の純粋モジュール）
// 6×6 盤面。車は縦横に固定された向きにだけスライドできる。
// 赤い車（target）を右端の出口へ出せばクリア。
// スライド1回（距離不問）を1手と数える。レイアウトは BFS で最短手数を検証済み。
export interface RhVehicle {
  x: number;
  y: number;
  len: 2 | 3;
  dir: "h" | "v";
  target?: boolean;
}

export interface RhLayout {
  name: string;
  vehicles: RhVehicle[];
  /** BFS で検証した最短手数 */
  optimal: number;
}

export interface RhDifficulty {
  id: string;
  label: string;
  layouts: RhLayout[];
}

export const RH_SIZE = 6;
/** 出口のある行（0始まり） */
export const RH_EXIT_ROW = 2;

export interface RhState {
  vehicles: RhVehicle[];
  moves: number;
}

/** 車が占めるセル一覧 */
export function vehicleCells(v: RhVehicle): Array<{ x: number; y: number }> {
  const cells: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < v.len; i++) {
    cells.push(v.dir === "h" ? { x: v.x + i, y: v.y } : { x: v.x, y: v.y + i });
  }
  return cells;
}

/** 占有グリッド（車のインデックス、空きは -1） */
export function occupancy(vehicles: RhVehicle[]): number[][] {
  const grid: number[][] = Array.from({ length: RH_SIZE }, () =>
    Array.from({ length: RH_SIZE }, () => -1)
  );
  vehicles.forEach((v, idx) => {
    for (const c of vehicleCells(v)) grid[c.y][c.x] = idx;
  });
  return grid;
}

export function targetIndex(vehicles: RhVehicle[]): number {
  return vehicles.findIndex((v) => v.target);
}

export function isSolved(vehicles: RhVehicle[]): boolean {
  const t = vehicles[targetIndex(vehicles)];
  return t.x + t.len === RH_SIZE;
}

/** 車 idx がスライドできる範囲（原点座標の最小・最大）。dir に沿った1軸のみ */
export function slideRange(vehicles: RhVehicle[], idx: number): { min: number; max: number } {
  const v = vehicles[idx];
  const grid = occupancy(vehicles);
  if (v.dir === "h") {
    let min = v.x;
    while (min > 0 && grid[v.y][min - 1] === -1) min--;
    let max = v.x;
    while (max + v.len < RH_SIZE && grid[v.y][max + v.len] === -1) max++;
    return { min, max };
  }
  let min = v.y;
  while (min > 0 && grid[min - 1][v.x] === -1) min--;
  let max = v.y;
  while (max + v.len < RH_SIZE && grid[max + v.len][v.x] === -1) max++;
  return { min, max };
}

/** 車 idx の原点を newOrigin（軸座標）へスライド。違法なら null */
export function slide(vehicles: RhVehicle[], idx: number, newOrigin: number): RhVehicle[] | null {
  const v = vehicles[idx];
  const range = slideRange(vehicles, idx);
  if (newOrigin < range.min || newOrigin > range.max) return null;
  if ((v.dir === "h" ? v.x : v.y) === newOrigin) return null;
  const next = vehicles.map((c) => ({ ...c }));
  if (v.dir === "h") next[idx].x = newOrigin;
  else next[idx].y = newOrigin;
  return next;
}

function stateKey(vehicles: RhVehicle[]): string {
  return vehicles.map((v) => v.x + "," + v.y).join("|");
}

/** BFS で最短手数を求める。解けなければ null */
export function solveBFS(vehicles: RhVehicle[], maxStates = 300000): number | null {
  if (isSolved(vehicles)) return 0;
  const seen = new Set<string>([stateKey(vehicles)]);
  let frontier: RhVehicle[][] = [vehicles];
  let depth = 0;
  while (frontier.length) {
    depth++;
    const nextFrontier: RhVehicle[][] = [];
    for (const vs of frontier) {
      for (let idx = 0; idx < vs.length; idx++) {
        const range = slideRange(vs, idx);
        const cur = vs[idx].dir === "h" ? vs[idx].x : vs[idx].y;
        for (let o = range.min; o <= range.max; o++) {
          if (o === cur) continue;
          const moved = slide(vs, idx, o)!;
          const key = stateKey(moved);
          if (seen.has(key)) continue;
          if (isSolved(moved)) return depth;
          seen.add(key);
          if (seen.size > maxStates) return null;
          nextFrontier.push(moved);
        }
      }
    }
    frontier = nextFrontier;
  }
  return null;
}

/** レイアウトが妥当（重なりなし・盤内・target が出口行の横向き）か */
export function validateLayout(layout: RhLayout): boolean {
  const seen = new Set<string>();
  let targets = 0;
  for (const v of layout.vehicles) {
    if (v.len !== 2 && v.len !== 3) return false;
    for (const c of vehicleCells(v)) {
      if (c.x < 0 || c.x >= RH_SIZE || c.y < 0 || c.y >= RH_SIZE) return false;
      const key = c.x + "," + c.y;
      if (seen.has(key)) return false;
      seen.add(key);
    }
    if (v.target) {
      targets++;
      if (v.dir !== "h" || v.y !== RH_EXIT_ROW) return false;
    }
  }
  return targets === 1;
}

export function createState(layout: RhLayout): RhState {
  return { vehicles: layout.vehicles.map((v) => ({ ...v })), moves: 0 };
}

/* 内蔵レイアウト（ランダム生成＋BFS 検証で最短手数を確認済み） */
export const RH_DIFFICULTIES: RhDifficulty[] = [
  {
    id: "easy",
    label: "かんたん",
    layouts: [
      { name: "第1問", optimal: 4, vehicles: [{x:1,y:2,len:2,dir:"h",target:true},{x:0,y:1,len:2,dir:"h"},{x:3,y:3,len:2,dir:"h"},{x:5,y:0,len:2,dir:"v"},{x:2,y:5,len:2,dir:"h"},{x:2,y:0,len:2,dir:"v"},{x:0,y:4,len:2,dir:"h"},{x:2,y:4,len:2,dir:"h"},{x:5,y:2,len:3,dir:"v"},{x:4,y:5,len:2,dir:"h"},{x:3,y:1,len:2,dir:"h"},{x:3,y:0,len:2,dir:"h"}] },
      { name: "第2問", optimal: 6, vehicles: [{x:1,y:2,len:2,dir:"h",target:true},{x:3,y:0,len:2,dir:"h"},{x:3,y:1,len:3,dir:"v"},{x:2,y:5,len:2,dir:"h"},{x:0,y:3,len:3,dir:"h"},{x:1,y:0,len:2,dir:"v"},{x:1,y:4,len:2,dir:"h"},{x:4,y:1,len:2,dir:"v"},{x:4,y:3,len:2,dir:"v"},{x:5,y:2,len:2,dir:"v"},{x:0,y:0,len:3,dir:"v"},{x:5,y:4,len:2,dir:"v"}] },
      { name: "第3問", optimal: 4, vehicles: [{x:1,y:2,len:2,dir:"h",target:true},{x:3,y:2,len:2,dir:"v"},{x:1,y:1,len:2,dir:"h"},{x:1,y:0,len:3,dir:"h"},{x:5,y:1,len:2,dir:"v"},{x:0,y:4,len:2,dir:"h"},{x:0,y:2,len:2,dir:"v"},{x:3,y:4,len:2,dir:"h"},{x:2,y:4,len:2,dir:"v"},{x:3,y:5,len:3,dir:"h"}] },
    ],
  },
  {
    id: "normal",
    label: "ふつう",
    layouts: [
      { name: "第1問", optimal: 12, vehicles: [{x:1,y:2,len:2,dir:"h",target:true},{x:1,y:1,len:3,dir:"h"},{x:3,y:4,len:3,dir:"h"},{x:4,y:3,len:2,dir:"h"},{x:1,y:3,len:2,dir:"v"},{x:0,y:4,len:2,dir:"v"},{x:3,y:2,len:2,dir:"v"},{x:4,y:0,len:2,dir:"v"},{x:5,y:0,len:2,dir:"v"},{x:0,y:2,len:2,dir:"v"},{x:0,y:0,len:2,dir:"h"},{x:2,y:0,len:2,dir:"h"}] },
      { name: "第2問", optimal: 12, vehicles: [{x:0,y:2,len:2,dir:"h",target:true},{x:2,y:4,len:2,dir:"v"},{x:1,y:0,len:2,dir:"h"},{x:3,y:3,len:2,dir:"v"},{x:4,y:4,len:2,dir:"v"},{x:0,y:0,len:2,dir:"v"},{x:0,y:5,len:2,dir:"h"},{x:4,y:2,len:2,dir:"v"},{x:2,y:1,len:2,dir:"h"},{x:2,y:2,len:2,dir:"v"}] },
      { name: "第3問", optimal: 10, vehicles: [{x:0,y:2,len:2,dir:"h",target:true},{x:0,y:3,len:2,dir:"h"},{x:4,y:3,len:2,dir:"v"},{x:1,y:1,len:3,dir:"h"},{x:5,y:1,len:2,dir:"v"},{x:1,y:0,len:2,dir:"h"},{x:1,y:4,len:3,dir:"h"},{x:0,y:5,len:2,dir:"h"},{x:2,y:2,len:2,dir:"v"},{x:5,y:4,len:2,dir:"v"},{x:4,y:0,len:2,dir:"h"},{x:2,y:5,len:2,dir:"h"}] },
    ],
  },
  {
    id: "hard",
    label: "むずかしい",
    layouts: [
      { name: "第1問", optimal: 21, vehicles: [{x:0,y:2,len:2,dir:"h",target:true},{x:4,y:1,len:2,dir:"v"},{x:2,y:4,len:2,dir:"v"},{x:2,y:2,len:2,dir:"v"},{x:0,y:0,len:3,dir:"h"},{x:3,y:3,len:2,dir:"h"},{x:3,y:1,len:2,dir:"v"},{x:0,y:4,len:2,dir:"v"},{x:4,y:4,len:2,dir:"h"},{x:5,y:1,len:2,dir:"v"},{x:4,y:5,len:2,dir:"h"},{x:1,y:1,len:2,dir:"h"}] },
      { name: "第2問", optimal: 20, vehicles: [{x:0,y:2,len:2,dir:"h",target:true},{x:1,y:0,len:2,dir:"v"},{x:3,y:2,len:2,dir:"v"},{x:1,y:5,len:3,dir:"h"},{x:5,y:4,len:2,dir:"v"},{x:2,y:3,len:2,dir:"v"},{x:5,y:1,len:2,dir:"v"},{x:3,y:0,len:2,dir:"h"},{x:0,y:4,len:2,dir:"v"},{x:4,y:2,len:2,dir:"v"},{x:0,y:3,len:2,dir:"h"},{x:4,y:4,len:2,dir:"v"},{x:2,y:1,len:2,dir:"v"}] },
      { name: "第3問", optimal: 19, vehicles: [{x:0,y:2,len:2,dir:"h",target:true},{x:5,y:1,len:3,dir:"v"},{x:0,y:0,len:2,dir:"h"},{x:2,y:4,len:2,dir:"h"},{x:1,y:3,len:2,dir:"v"},{x:2,y:0,len:2,dir:"h"},{x:2,y:2,len:2,dir:"v"},{x:4,y:5,len:2,dir:"h"},{x:3,y:1,len:3,dir:"v"},{x:0,y:3,len:2,dir:"v"},{x:4,y:3,len:2,dir:"v"}] },
    ],
  },
];
