// 倉庫番 ロジックテスト（収録レベルの解可能性をプッシュ単位BFSで保証する）
import { describe, it, expect } from "vitest";
import {
  SOKOBAN_DIFFICULTIES, parseLevel, movePlayer, isCleared, hasDeadlock,
} from "../src/games/sokoban.js";
import type { SokobanState, SokobanDirection } from "../src/games/sokoban.js";

const DIRS: SokobanDirection[] = ["left", "right", "up", "down"];
const DXY: Record<SokobanDirection, [number, number]> = {
  left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1],
};

/* プレイヤーの到達可能範囲（壁と箱を避ける洪水） */
function reachable(state: SokobanState): Set<number> {
  const { width, height, walls } = state;
  const seen = new Set<number>([state.player]);
  const stack = [state.player];
  while (stack.length) {
    const cur = stack.pop()!;
    const cx = cur % width, cy = Math.floor(cur / width);
    for (const d of DIRS) {
      const [dx, dy] = DXY[d];
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      const ni = ny * width + nx;
      if (seen.has(ni) || walls.has(ni) || state.boxes.includes(ni)) continue;
      seen.add(ni);
      stack.push(ni);
    }
  }
  return seen;
}

/* プッシュ単位の BFS ソルバ: 解ければ必要プッシュ数、解けなければ null */
function solvePushes(initial: SokobanState, cap = 400000): number | null {
  const key = (player: number, boxes: number[]) =>
    player + "|" + boxes.slice().sort((a, b) => a - b).join(",");
  const seen = new Set<string>([key(initial.player, initial.boxes)]);
  let frontier: SokobanState[] = [initial];
  let depth = 0;
  while (frontier.length) {
    const next: SokobanState[] = [];
    for (const st of frontier) {
      if (isCleared(st)) return depth;
      const reach = reachable(st);
      for (let bi = 0; bi < st.boxes.length; bi++) {
        const box = st.boxes[bi];
        const bx = box % st.width, by = Math.floor(box / st.width);
        for (const d of DIRS) {
          const [dx, dy] = DXY[d];
          const stand = (by - dy) * st.width + (bx - dx);
          const dest = (by + dy) * st.width + (bx + dx);
          if (!reach.has(stand)) continue;
          if (st.walls.has(dest) || st.boxes.includes(dest)) continue;
          const boxes = st.boxes.slice();
          boxes[bi] = dest;
          const ns: SokobanState = { ...st, boxes, player: box };
          const k = key(ns.player, ns.boxes);
          if (seen.has(k)) continue;
          seen.add(k);
          if (seen.size > cap) return null;
          next.push(ns);
        }
      }
    }
    frontier = next;
    depth++;
  }
  return null;
}

describe("parseLevel / movePlayer", () => {
  const st = parseLevel(SOKOBAN_DIFFICULTIES[0].levels[0].map);
  it("レベルを正しく読む", () => {
    expect(st.width).toBe(5);
    expect(st.boxes.length).toBe(1);
    expect(st.goals.size).toBe(1);
    expect(st.player).toBeGreaterThanOrEqual(0);
  });
  it("壁には進めない", () => {
    const r = movePlayer(st, "left"); // プレイヤーは (1,1)、左は壁
    expect(r.moved).toBe(false);
  });
  it("下へ2回で箱をゴールへ押してクリア", () => {
    let s = st;
    s = movePlayer(s, "down").state; // 箱の上へ回る前にまず隣へ
    // 初期配置: player(1,1) box(2,2) goal(2,3)
    s = parseLevel(SOKOBAN_DIFFICULTIES[0].levels[0].map);
    s = movePlayer(s, "right").state; // (2,1) 箱の上
    const r = movePlayer(s, "down"); // 箱を押す
    expect(r.pushed).toBe(true);
    expect(isCleared(r.state)).toBe(true);
  });
  it("箱は2つ同時に押せない／壁の先には押せない", () => {
    const packed = parseLevel([
      "#####",
      "#@$$#",
      "#####",
    ]);
    expect(movePlayer(packed, "right").moved).toBe(false);
    const wallBehind = parseLevel([
      "#####",
      "#@$##",
      "#####",
    ]);
    expect(movePlayer(wallBehind, "right").moved).toBe(false);
  });
  it("角の箱は行き詰まりとして検出される", () => {
    const cornered = parseLevel([
      "#####",
      "#$  #",
      "# @ #",
      "#  .#",
      "#####",
    ]);
    expect(hasDeadlock(cornered)).toBe(true);
    expect(hasDeadlock(st)).toBe(false);
  });
});

describe("収録レベル", () => {
  it("全レベルで箱とゴールの数が一致し、プレイヤーが1人いる", () => {
    for (const d of SOKOBAN_DIFFICULTIES) {
      for (const lv of d.levels) {
        const s = parseLevel(lv.map);
        expect(s.boxes.length, d.id + "/" + lv.name).toBe(s.goals.size);
        expect(s.player).toBeGreaterThanOrEqual(0);
        expect(isCleared(s)).toBe(false);
      }
    }
  });
  it("全レベルが解ける（プッシュ単位BFSで検証）", () => {
    for (const d of SOKOBAN_DIFFICULTIES) {
      for (const lv of d.levels) {
        const s = parseLevel(lv.map);
        const pushes = solvePushes(s);
        expect(pushes, d.id + "/" + lv.name + " が解けること").not.toBeNull();
        expect(pushes!).toBeGreaterThan(0);
      }
    }
  }, 120000);
  it("難易度は3段階・レベル総数は7", () => {
    expect(SOKOBAN_DIFFICULTIES.length).toBe(3);
    const total = SOKOBAN_DIFFICULTIES.reduce((a, d) => a + d.levels.length, 0);
    expect(total).toBe(7);
  });
});
