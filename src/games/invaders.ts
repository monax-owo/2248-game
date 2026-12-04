// インベーダー ロジック（UI 非依存の純粋モジュール）
// フィールドは 480×360 の論理座標。敵編隊は横移動し、端で下がって反転する。
// 全滅で次ウェーブ（速く・低く）。敵弾被弾でライフ減、編隊が地上に届くと即敗北。
export const IV_W = 480;
export const IV_H = 360;
export const IV_COLS = 8;
export const IV_ROWS = 4;
export const IV_ENEMY_W = 28;
export const IV_ENEMY_H = 20;
export const IV_GAP_X = 44;
export const IV_GAP_Y = 34;
export const IV_PLAYER_Y = IV_H - 26;
export const IV_GROUND_Y = IV_H - 44;

export interface IvDifficulty {
  id: string;
  label: string;
  moveIntervalMs: number; // 編隊が1歩動く間隔の初期値（小さいほど速い）
  fireIntervalMs: number; // 敵の発射試行間隔（小さいほど多い）
  fireProb: number;       // 1回の試行で撃つ確率
}

export const IV_DIFFICULTIES: IvDifficulty[] = [
  { id: "easy", label: "かんたん ゆっくり", moveIntervalMs: 640, fireIntervalMs: 900, fireProb: 0.5 },
  { id: "normal", label: "ふつう", moveIntervalMs: 480, fireIntervalMs: 700, fireProb: 0.65 },
  { id: "hard", label: "むずかしい 速い・弾幕", moveIntervalMs: 360, fireIntervalMs: 520, fireProb: 0.85 },
];

export const IV_ROW_SCORE = [30, 20, 20, 10]; // 上の段ほど高得点

export interface IvBullet { x: number; y: number }

export interface IvState {
  playerX: number;
  bullet: IvBullet | null; // プレイヤーの弾は同時1発
  enemyBullets: IvBullet[];
  alive: boolean[]; // IV_COLS × IV_ROWS
  formX: number;
  formY: number;
  dirX: 1 | -1;
  moveAcc: number;  // ms 蓄積
  fireAcc: number;
  fireCooldown: number; // プレイヤー発射の残り秒
  score: number;
  lives: number;
  wave: number;
  phase: "playing" | "over";
}

export function enemyPos(s: IvState, col: number, row: number): { x: number; y: number } {
  return { x: s.formX + col * IV_GAP_X, y: s.formY + row * IV_GAP_Y };
}

export function aliveCount(s: IvState): number {
  return s.alive.reduce((n, a) => n + (a ? 1 : 0), 0);
}

export function createGame(diff: IvDifficulty): IvState {
  void diff;
  return {
    playerX: IV_W / 2,
    bullet: null,
    enemyBullets: [],
    alive: new Array(IV_COLS * IV_ROWS).fill(true),
    formX: (IV_W - (IV_COLS - 1) * IV_GAP_X - IV_ENEMY_W) / 2,
    formY: 36,
    dirX: 1,
    moveAcc: 0,
    fireAcc: 0,
    fireCooldown: 0,
    score: 0,
    lives: 3,
    wave: 1,
    phase: "playing",
  };
}

/* ウェーブ開始時の編隊リセット（速く・少し低く） */
function resetFormation(s: IvState): void {
  const fresh = createGame(IV_DIFFICULTIES[0]);
  s.alive = fresh.alive;
  s.formX = fresh.formX;
  s.formY = fresh.formY + Math.min(40, (s.wave - 1) * 10);
  s.dirX = 1;
  s.moveAcc = 0;
  s.enemyBullets = [];
  s.bullet = null;
}

/* 現在の残数に応じた編隊の移動間隔（残り少ないほど速い） */
export function currentMoveInterval(s: IvState, diff: IvDifficulty): number {
  const total = IV_COLS * IV_ROWS;
  const ratio = aliveCount(s) / total;
  const waveMul = Math.pow(0.88, s.wave - 1);
  return Math.max(90, diff.moveIntervalMs * (0.35 + 0.65 * ratio) * waveMul);
}

export interface IvInput { move: number; fire: boolean }

export function stepGame(
  s: IvState, diff: IvDifficulty, dtSec: number, input: IvInput,
  rng: () => number = Math.random,
): void {
  if (s.phase !== "playing") return;
  const dtMs = dtSec * 1000;

  // プレイヤー移動
  s.playerX = Math.max(18, Math.min(IV_W - 18, s.playerX + input.move * 250 * dtSec));

  // 発射
  s.fireCooldown -= dtSec;
  if (input.fire && !s.bullet && s.fireCooldown <= 0) {
    s.bullet = { x: s.playerX, y: IV_PLAYER_Y - 12 };
    s.fireCooldown = 0.25;
  }

  // プレイヤーの弾
  if (s.bullet) {
    s.bullet.y -= 380 * dtSec;
    if (s.bullet.y < 0) s.bullet = null;
    else {
      outer: for (let row = 0; row < IV_ROWS; row++) {
        for (let col = 0; col < IV_COLS; col++) {
          const idx = row * IV_COLS + col;
          if (!s.alive[idx]) continue;
          const p = enemyPos(s, col, row);
          if (
            s.bullet.x >= p.x - 4 && s.bullet.x <= p.x + IV_ENEMY_W + 4 &&
            s.bullet.y >= p.y - 4 && s.bullet.y <= p.y + IV_ENEMY_H + 4
          ) {
            s.alive[idx] = false;
            s.score += IV_ROW_SCORE[row];
            s.bullet = null;
            break outer;
          }
        }
      }
    }
  }

  // 編隊移動
  s.moveAcc += dtMs;
  const interval = currentMoveInterval(s, diff);
  while (s.moveAcc >= interval) {
    s.moveAcc -= interval;
    const stepX = 8;
    let minX = Infinity;
    let maxX = -Infinity;
    for (let col = 0; col < IV_COLS; col++) {
      for (let row = 0; row < IV_ROWS; row++) {
        if (!s.alive[row * IV_COLS + col]) continue;
        const p = enemyPos(s, col, row);
        minX = Math.min(minX, p.x);
        maxX = Math.max(maxX, p.x + IV_ENEMY_W);
      }
    }
    if (aliveCount(s) === 0) break;
    if ((s.dirX === 1 && maxX + stepX > IV_W - 8) || (s.dirX === -1 && minX - stepX < 8)) {
      s.formY += 14;
      s.dirX = (s.dirX * -1) as 1 | -1;
    } else {
      s.formX += stepX * s.dirX;
    }
  }

  // 地上到達チェック
  for (let col = 0; col < IV_COLS; col++) {
    for (let row = 0; row < IV_ROWS; row++) {
      if (!s.alive[row * IV_COLS + col]) continue;
      const p = enemyPos(s, col, row);
      if (p.y + IV_ENEMY_H >= IV_GROUND_Y) {
        s.phase = "over";
        return;
      }
    }
  }

  // 敵の発射
  s.fireAcc += dtMs;
  while (s.fireAcc >= diff.fireIntervalMs) {
    s.fireAcc -= diff.fireIntervalMs;
    if (rng() < diff.fireProb) {
      // ランダムな列の最下段の敵が撃つ
      const cols: number[] = [];
      for (let col = 0; col < IV_COLS; col++) {
        for (let row = IV_ROWS - 1; row >= 0; row--) {
          if (s.alive[row * IV_COLS + col]) { cols.push(col); break; }
        }
      }
      if (cols.length) {
        const col = cols[Math.floor(rng() * cols.length)];
        for (let row = IV_ROWS - 1; row >= 0; row--) {
          if (s.alive[row * IV_COLS + col]) {
            const p = enemyPos(s, col, row);
            s.enemyBullets.push({ x: p.x + IV_ENEMY_W / 2, y: p.y + IV_ENEMY_H });
            break;
          }
        }
      }
    }
  }

  // 敵弾の移動と被弾
  const kept: IvBullet[] = [];
  for (const b of s.enemyBullets) {
    b.y += 170 * dtSec;
    if (b.y > IV_H) continue;
    if (Math.abs(b.x - s.playerX) <= 16 && b.y >= IV_PLAYER_Y - 8 && b.y <= IV_PLAYER_Y + 10) {
      s.lives--;
      if (s.lives <= 0) {
        s.phase = "over";
        return;
      }
      continue; // 当たった弾は消える
    }
    kept.push(b);
  }
  s.enemyBullets = kept;

  // 全滅 → 次ウェーブ
  if (aliveCount(s) === 0) {
    s.wave++;
    resetFormation(s);
  }
}
