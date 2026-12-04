// 倉庫番 ロジック（UI 非依存の純粋モジュール）
// レベル表記: '#'=壁 ' '=床 '@'=プレイヤー '$'=箱 '.'=ゴール
//             '*'=ゴール上の箱 '+'=ゴール上のプレイヤー
export interface SokobanLevel {
  name: string;
  map: string[];
}

export interface SokobanDifficulty {
  id: string;
  label: string;
  levels: SokobanLevel[];
}

export interface SokobanState {
  width: number;
  height: number;
  walls: ReadonlySet<number>;
  goals: ReadonlySet<number>;
  boxes: number[];
  player: number;
}

export function parseLevel(map: string[]): SokobanState {
  const height = map.length;
  const width = Math.max(...map.map((r) => r.length));
  const walls = new Set<number>();
  const goals = new Set<number>();
  const boxes: number[] = [];
  let player = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const ch = map[y][x] ?? "#";
      const idx = y * width + x;
      if (ch === "#") walls.add(idx);
      else if (ch === ".") goals.add(idx);
      else if (ch === "$") boxes.push(idx);
      else if (ch === "*") { goals.add(idx); boxes.push(idx); }
      else if (ch === "@") player = idx;
      else if (ch === "+") { goals.add(idx); player = idx; }
    }
  }
  return { width, height, walls, goals, boxes, player };
}

export type SokobanDirection = "left" | "right" | "up" | "down";

const DELTAS: Record<SokobanDirection, [number, number]> = {
  left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1],
};

export interface SokobanMoveResult {
  state: SokobanState;
  moved: boolean;
  pushed: boolean;
}

/* プレイヤーを1マス動かす（箱があれば押す）。元の状態は変更しない */
export function movePlayer(state: SokobanState, dir: SokobanDirection): SokobanMoveResult {
  const [dx, dy] = DELTAS[dir];
  const { width, height } = state;
  const px = state.player % width, py = Math.floor(state.player / width);
  const tx = px + dx, ty = py + dy;
  const unchanged = { state, moved: false, pushed: false };
  if (tx < 0 || ty < 0 || tx >= width || ty >= height) return unchanged;
  const target = ty * width + tx;
  if (state.walls.has(target)) return unchanged;
  const boxAt = state.boxes.indexOf(target);
  if (boxAt === -1) {
    return { state: { ...state, player: target }, moved: true, pushed: false };
  }
  const bx = tx + dx, by = ty + dy;
  if (bx < 0 || by < 0 || bx >= width || by >= height) return unchanged;
  const boxTarget = by * width + bx;
  if (state.walls.has(boxTarget) || state.boxes.includes(boxTarget)) return unchanged;
  const boxes = state.boxes.slice();
  boxes[boxAt] = boxTarget;
  return { state: { ...state, boxes, player: target }, moved: true, pushed: true };
}

/* 全ゴールが箱で埋まればクリア */
export function isCleared(state: SokobanState): boolean {
  for (const g of state.goals) {
    if (!state.boxes.includes(g)) return false;
  }
  return true;
}

/* 行き詰まりの簡易検出: 壁際の角に箱が入ったら（ゴール上を除く）詰み */
export function hasDeadlock(state: SokobanState): boolean {
  const { width, walls, goals } = state;
  const isWall = (idx: number) => idx < 0 || walls.has(idx);
  for (const b of state.boxes) {
    if (goals.has(b)) continue;
    const up = isWall(b - width), down = isWall(b + width);
    const left = isWall(b - 1), right = isWall(b + 1);
    if ((up || down) && (left || right)) return true;
  }
  return false;
}

export const SOKOBAN_DIFFICULTIES: SokobanDifficulty[] = [
  {
    id: "easy",
    label: "かんたん",
    levels: [
      {
        name: "その1",
        map: [
          "#####",
          "#@  #",
          "# $ #",
          "# . #",
          "#####",
        ],
      },
      {
        name: "その2",
        map: [
          "######",
          "#    #",
          "# @$ #",
          "#  . #",
          "######",
        ],
      },
      {
        name: "その3",
        map: [
          "#######",
          "#     #",
          "# $ $ #",
          "# . . #",
          "#  @  #",
          "#######",
        ],
      },
    ],
  },
  {
    id: "normal",
    label: "ふつう",
    levels: [
      {
        name: "その1",
        map: [
          "########",
          "#      #",
          "# @$ . #",
          "#  $$  #",
          "#  ..  #",
          "########",
        ],
      },
      {
        name: "その2",
        map: [
          "########",
          "#  .   #",
          "#  $   #",
          "# @$$ .#",
          "#  .   #",
          "########",
        ],
      },
    ],
  },
  {
    id: "hard",
    label: "むずかしい",
    levels: [
      {
        name: "その1",
        map: [
          "#########",
          "#       #",
          "# $  $. #",
          "# .  $  #",
          "#    .@ #",
          "# $     #",
          "# .     #",
          "#########",
        ],
      },
      {
        name: "その2",
        map: [
          "#########",
          "#  ..   #",
          "#  $$   #",
          "# .@$ . #",
          "#  $$   #",
          "#  .    #",
          "#########",
        ],
      },
    ],
  },
];
