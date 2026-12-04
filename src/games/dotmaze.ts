// ドットイート ロジック（UI 非依存の純粋モジュール）
// 固定の手設計迷路。ドット全消しでクリア、ゴースト接触でミス（ライフ制）。
// ゴーストAI: 確率でプレイヤーへ近づく方向（マンハッタン距離最小）、残りはランダム。
export type DmDir = "up" | "down" | "left" | "right";
export const DM_DIRS: DmDir[] = ["up", "down", "left", "right"];
export const DM_DELTA: Record<DmDir, { x: number; y: number }> = {
  up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 },
};
export const DM_OPPOSITE: Record<DmDir, DmDir> = { up: "down", down: "up", left: "right", right: "left" };

export const DM_MAZE: string[] = [
  "#################",
  "#.......#.......#",
  "#.##.##.#.##.##.#",
  "#...............#",
  "#.##.#.###.#.##.#",
  "#....#..P..#....#",
  "####.##GGG##.####",
  "#....#.....#....#",
  "#.##.#.###.#.##.#",
  "#...............#",
  "#.##.##.#.##.##.#",
  "#.......#.......#",
  "#################",
];

export interface DmDifficulty {
  id: string;
  label: string;
  ghosts: number;
  ghostEveryTicks: number; // 何ティックごとにゴーストが1マス動くか（小さいほど速い）
  chaseProb: number;
  lives: number;
}

export const DM_DIFFICULTIES: DmDifficulty[] = [
  { id: "easy", label: "かんたん ゴースト2・遅い", ghosts: 2, ghostEveryTicks: 3, chaseProb: 0.4, lives: 3 },
  { id: "normal", label: "ふつう ゴースト3", ghosts: 3, ghostEveryTicks: 2, chaseProb: 0.6, lives: 3 },
  { id: "hard", label: "むずかしい ゴースト4・賢い", ghosts: 4, ghostEveryTicks: 2, chaseProb: 0.85, lives: 3 },
];

export const DM_DOT_POINTS = 10;

export interface DmPos { x: number; y: number }
export interface DmGhost extends DmPos { dir: DmDir }

export interface DmMazeInfo {
  w: number;
  h: number;
  walls: Set<string>;
  dots: Set<string>;
  playerStart: DmPos;
  ghostStarts: DmPos[];
}

export function dmKey(x: number, y: number): string {
  return x + "," + y;
}

export function parseMaze(rows: string[] = DM_MAZE): DmMazeInfo {
  const walls = new Set<string>();
  const dots = new Set<string>();
  const ghostStarts: DmPos[] = [];
  let playerStart: DmPos = { x: 1, y: 1 };
  const h = rows.length;
  const w = rows[0].length;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const ch = rows[y][x];
      if (ch === "#") walls.add(dmKey(x, y));
      else if (ch === ".") dots.add(dmKey(x, y));
      else if (ch === "P") playerStart = { x, y };
      else if (ch === "G") ghostStarts.push({ x, y });
    }
  }
  return { w, h, walls, dots, playerStart, ghostStarts };
}

export interface DmState {
  player: DmPos;
  dir: DmDir;
  nextDir: DmDir;
  ghosts: DmGhost[];
  dots: Set<string>;
  score: number;
  lives: number;
  phase: "playing" | "clear" | "over";
}

const MAZE = parseMaze();

export function createGame(diff: DmDifficulty): DmState {
  const ghosts: DmGhost[] = [];
  for (let i = 0; i < diff.ghosts; i++) {
    const start = MAZE.ghostStarts[i % MAZE.ghostStarts.length];
    ghosts.push({ x: start.x, y: start.y, dir: i % 2 === 0 ? "left" : "right" });
  }
  return {
    player: { ...MAZE.playerStart },
    dir: "left",
    nextDir: "left",
    ghosts,
    dots: new Set(MAZE.dots),
    score: 0,
    lives: diff.lives,
    phase: "playing",
  };
}

export function isWall(x: number, y: number): boolean {
  return MAZE.walls.has(dmKey(x, y));
}

/* ミス後に位置だけ初期化する */
export function resetPositions(s: DmState, diff: DmDifficulty): void {
  const fresh = createGame(diff);
  s.player = fresh.player;
  s.dir = fresh.dir;
  s.nextDir = fresh.nextDir;
  s.ghosts = fresh.ghosts;
}

/* プレイヤーを1マス進める（予約方向を優先）。ドットを食べたら true。 */
export function stepPlayer(s: DmState): boolean {
  const tryMove = (d: DmDir): boolean => {
    const delta = DM_DELTA[d];
    const nx = s.player.x + delta.x;
    const ny = s.player.y + delta.y;
    if (isWall(nx, ny)) return false;
    s.player = { x: nx, y: ny };
    s.dir = d;
    return true;
  };
  if (s.nextDir !== s.dir) {
    if (!tryMove(s.nextDir)) tryMove(s.dir);
  } else {
    tryMove(s.dir);
  }
  const k = dmKey(s.player.x, s.player.y);
  if (s.dots.has(k)) {
    s.dots.delete(k);
    s.score += DM_DOT_POINTS;
    if (s.dots.size === 0) s.phase = "clear";
    return true;
  }
  return false;
}

/* ゴースト1体を1マス進める */
export function stepGhost(s: DmState, g: DmGhost, diff: DmDifficulty, rng: () => number = Math.random): void {
  const options = DM_DIRS.filter((d) => {
    if (d === DM_OPPOSITE[g.dir]) return false;
    const delta = DM_DELTA[d];
    return !isWall(g.x + delta.x, g.y + delta.y);
  });
  let choices = options;
  if (choices.length === 0) {
    const back = DM_OPPOSITE[g.dir];
    const delta = DM_DELTA[back];
    if (!isWall(g.x + delta.x, g.y + delta.y)) choices = [back];
    else return;
  }
  let chosen: DmDir;
  if (rng() < diff.chaseProb) {
    let best = Infinity;
    let bestDirs: DmDir[] = [];
    for (const d of choices) {
      const delta = DM_DELTA[d];
      const dist = Math.abs(g.x + delta.x - s.player.x) + Math.abs(g.y + delta.y - s.player.y);
      if (dist < best) { best = dist; bestDirs = [d]; }
      else if (dist === best) bestDirs.push(d);
    }
    chosen = bestDirs[Math.floor(rng() * bestDirs.length)];
  } else {
    chosen = choices[Math.floor(rng() * choices.length)];
  }
  const delta = DM_DELTA[chosen];
  g.x += delta.x;
  g.y += delta.y;
  g.dir = chosen;
}

/* ゴーストと接触しているか */
export function isCaught(s: DmState): boolean {
  return s.ghosts.some((g) => g.x === s.player.x && g.y === s.player.y);
}

/* 接触処理: ライフを減らし、0ならゲームオーバー。接触していなければ false。 */
export function applyCatch(s: DmState, diff: DmDifficulty): boolean {
  if (!isCaught(s)) return false;
  s.lives--;
  if (s.lives <= 0) {
    s.phase = "over";
  } else {
    resetPositions(s, diff);
  }
  return true;
}
