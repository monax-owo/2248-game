import { describe, it, expect } from "vitest";
import {
  DM_DIFFICULTIES, DM_DOT_POINTS, parseMaze, createGame,
  stepPlayer, stepGhost, isCaught, applyCatch, isWall, dmKey,
} from "../src/games/dotmaze.js";

describe("dotmaze difficulties", () => {
  it("3段階あり、ゴースト数と賢さが上がる", () => {
    expect(DM_DIFFICULTIES).toHaveLength(3);
    const [e, n, h] = DM_DIFFICULTIES;
    expect(e.ghosts).toBeLessThan(n.ghosts);
    expect(n.ghosts).toBeLessThanOrEqual(h.ghosts);
    expect(e.ghostEveryTicks).toBeGreaterThanOrEqual(n.ghostEveryTicks);
    expect(e.chaseProb).toBeLessThan(h.chaseProb);
  });
});

describe("dotmaze maze", () => {
  it("全ドットがプレイヤー初期位置から到達可能（BFS）", () => {
    const info = parseMaze();
    expect(info.dots.size).toBeGreaterThan(50);
    expect(info.ghostStarts.length).toBeGreaterThanOrEqual(3);
    const seen = new Set<string>([dmKey(info.playerStart.x, info.playerStart.y)]);
    const queue = [info.playerStart];
    while (queue.length) {
      const p = queue.shift()!;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = p.x + dx, ny = p.y + dy;
        const k = dmKey(nx, ny);
        if (seen.has(k) || info.walls.has(k)) continue;
        seen.add(k);
        queue.push({ x: nx, y: ny });
      }
    }
    for (const d of info.dots) expect(seen.has(d)).toBe(true);
    for (const g of info.ghostStarts) expect(seen.has(dmKey(g.x, g.y))).toBe(true);
  });
});

describe("dotmaze player", () => {
  it("壁には進めず、ドットを食べるとスコア加算", () => {
    const s = createGame(DM_DIFFICULTIES[0]);
    const startDots = s.dots.size;
    // 初期方向は左。左隣は '.' のはず
    const ate = stepPlayer(s);
    expect(ate).toBe(true);
    expect(s.score).toBe(DM_DOT_POINTS);
    expect(s.dots.size).toBe(startDots - 1);
    // 上は壁（初期位置の上は迷路内通路）…壁方向を予約しても進まないことを別途確認
    const before = { ...s.player };
    s.dir = "up";
    s.nextDir = "up";
    // プレイヤーの真上が壁になる位置まで移動させる代わりに、壁セルの隣に置く
    s.player = { x: 1, y: 1 };
    s.dir = "up";
    s.nextDir = "up";
    stepPlayer(s);
    expect(s.player).toEqual({ x: 1, y: 1 });
    expect(before).toBeDefined();
  });
  it("ドット全消しでクリアphase", () => {
    const s = createGame(DM_DIFFICULTIES[0]);
    s.dots = new Set([dmKey(s.player.x - 1, s.player.y)]);
    stepPlayer(s);
    expect(s.phase).toBe("clear");
  });
});

describe("dotmaze ghost", () => {
  it("ゴーストは壁を抜けない", () => {
    const s = createGame(DM_DIFFICULTIES[2]);
    for (let i = 0; i < 200; i++) {
      for (const g of s.ghosts) {
        stepGhost(s, g, DM_DIFFICULTIES[2]);
        expect(isWall(g.x, g.y)).toBe(false);
      }
    }
  });
  it("追跡モードではプレイヤーへ近づく", () => {
    const diff = { ...DM_DIFFICULTIES[0], chaseProb: 1 };
    const s = createGame(diff);
    // ゴーストをプレイヤーの右3マス（通路）に置く
    const g = s.ghosts[0];
    g.x = s.player.x + 3;
    g.y = s.player.y;
    g.dir = "up";
    const before = Math.abs(g.x - s.player.x) + Math.abs(g.y - s.player.y);
    stepGhost(s, g, diff, () => 0);
    const after = Math.abs(g.x - s.player.x) + Math.abs(g.y - s.player.y);
    expect(after).toBe(before - 1);
  });
  it("接触でライフが減り、0でゲームオーバー", () => {
    const diff = DM_DIFFICULTIES[0];
    const s = createGame(diff);
    s.ghosts[0].x = s.player.x;
    s.ghosts[0].y = s.player.y;
    expect(isCaught(s)).toBe(true);
    expect(applyCatch(s, diff)).toBe(true);
    expect(s.lives).toBe(diff.lives - 1);
    expect(s.phase).toBe("playing");
    s.lives = 1;
    s.ghosts[0].x = s.player.x;
    s.ghosts[0].y = s.player.y;
    applyCatch(s, diff);
    expect(s.phase).toBe("over");
  });
});
