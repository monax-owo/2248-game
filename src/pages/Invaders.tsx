// インベーダー ゲーム画面（ルート: /invaders）
// ロジックは src/games/invaders.ts。Canvas 描画。
// 操作: ←→/AD 移動、スペース 発射。タッチボタン併設。
import { createSignal, For, Show, onCleanup } from "solid-js";
import { url } from "../link.js";
import {
  IV_W, IV_H, IV_COLS, IV_ROWS, IV_ENEMY_W, IV_ENEMY_H, IV_PLAYER_Y, IV_GROUND_Y,
  IV_DIFFICULTIES, createGame, stepGame, enemyPos, aliveCount,
} from "../games/invaders.js";
import type { IvState } from "../games/invaders.js";
import { loadRecord, saveRecord } from "../games/records.js";

type Phase = "ready" | "playing" | "paused" | "over";
interface IvBest { bestScore: number; bestWave: number; plays: number }

export default function Invaders() {
  const [diffIdx, setDiffIdx] = createSignal(1);
  const diff = () => IV_DIFFICULTIES[diffIdx()];
  const [phase, setPhase] = createSignal<Phase>("ready");
  const [hud, setHud] = createSignal({ score: 0, lives: 3, wave: 1, left: IV_COLS * IV_ROWS });
  const [records, setRecords] = createSignal<Record<string, IvBest>>(
    loadRecord<Record<string, IvBest>>("invaders", "best", {})
  );
  const rec = () => records()[diff().id];

  let canvas: HTMLCanvasElement | undefined;
  let state: IvState = createGame(IV_DIFFICULTIES[1]);
  let raf = 0;
  let lastTs = 0;
  const keys = { left: false, right: false, fire: false };
  const touch = { left: false, right: false, fire: false };
  let colors = { bg: "#20242c", ink: "#f2f2f2", accent: "#4a90d9", soft: "#9aa", danger: "#e2483d" };
  let colorTheme = "__init";

  function readColors(): void {
    const theme = document.documentElement.dataset.theme ?? "";
    if (theme === colorTheme) return;
    colorTheme = theme;
    const cs = getComputedStyle(document.documentElement);
    colors = {
      bg: cs.getPropertyValue("--board-bg").trim() || "#20242c",
      ink: cs.getPropertyValue("--ink").trim() || "#f2f2f2",
      accent: cs.getPropertyValue("--accent").trim() || "#4a90d9",
      soft: cs.getPropertyValue("--ink-soft").trim() || "#9aa",
      danger: "#e2483d",
    };
  }

  function draw(): void {
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    readColors();
    ctx.fillStyle = colors.bg;
    ctx.fillRect(0, 0, IV_W, IV_H);
    // 地上ライン
    ctx.strokeStyle = colors.danger;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, IV_GROUND_Y + 16);
    ctx.lineTo(IV_W, IV_GROUND_Y + 16);
    ctx.stroke();
    // 敵（段ごとに色を変える）
    const rowColors = [colors.danger, colors.accent, colors.accent, colors.soft];
    for (let row = 0; row < IV_ROWS; row++) {
      for (let col = 0; col < IV_COLS; col++) {
        if (!state.alive[row * IV_COLS + col]) continue;
        const p = enemyPos(state, col, row);
        ctx.fillStyle = rowColors[row];
        ctx.beginPath();
        ctx.roundRect(p.x, p.y, IV_ENEMY_W, IV_ENEMY_H, 5);
        ctx.fill();
        ctx.fillStyle = colors.bg;
        ctx.fillRect(p.x + 6, p.y + 6, 4, 4);
        ctx.fillRect(p.x + IV_ENEMY_W - 10, p.y + 6, 4, 4);
      }
    }
    // プレイヤー
    ctx.fillStyle = colors.accent;
    ctx.beginPath();
    ctx.moveTo(state.playerX, IV_PLAYER_Y - 12);
    ctx.lineTo(state.playerX - 15, IV_PLAYER_Y + 8);
    ctx.lineTo(state.playerX + 15, IV_PLAYER_Y + 8);
    ctx.closePath();
    ctx.fill();
    // 弾
    ctx.fillStyle = colors.ink;
    if (state.bullet) ctx.fillRect(state.bullet.x - 1.5, state.bullet.y - 6, 3, 10);
    ctx.fillStyle = colors.danger;
    for (const b of state.enemyBullets) ctx.fillRect(b.x - 1.5, b.y - 5, 3, 9);
  }

  function syncHud(): void {
    setHud({ score: state.score, lives: state.lives, wave: state.wave, left: aliveCount(state) });
  }

  function loop(ts: number): void {
    if (phase() !== "playing") return;
    const dt = Math.min(0.033, lastTs ? (ts - lastTs) / 1000 : 0.016);
    lastTs = ts;
    const move = (keys.left || touch.left ? -1 : 0) + (keys.right || touch.right ? 1 : 0);
    stepGame(state, diff(), dt, { move, fire: keys.fire || touch.fire });
    syncHud();
    draw();
    if (state.phase === "over") {
      setPhase("over");
      const id = diff().id;
      const prev = records()[id] ?? { bestScore: 0, bestWave: 0, plays: 0 };
      const next: IvBest = {
        bestScore: Math.max(prev.bestScore, state.score),
        bestWave: Math.max(prev.bestWave, state.wave),
        plays: prev.plays + 1,
      };
      const all = { ...records(), [id]: next };
      setRecords(all);
      saveRecord("invaders", "best", all);
      return;
    }
    raf = requestAnimationFrame(loop);
  }

  function start(idx: number): void {
    cancelAnimationFrame(raf);
    setDiffIdx(idx);
    state = createGame(IV_DIFFICULTIES[idx]);
    syncHud();
    setPhase("playing");
    lastTs = 0;
    draw();
    raf = requestAnimationFrame(loop);
  }

  function togglePause(): void {
    if (phase() === "playing") {
      setPhase("paused");
      cancelAnimationFrame(raf);
    } else if (phase() === "paused") {
      setPhase("playing");
      lastTs = 0;
      raf = requestAnimationFrame(loop);
    }
  }

  function selectDiff(idx: number): void {
    if (phase() === "playing" || phase() === "paused") return;
    setDiffIdx(idx);
    state = createGame(IV_DIFFICULTIES[idx]);
    syncHud();
    setPhase("ready");
    draw();
  }

  const KEYMAP: Record<string, keyof typeof keys> = {
    ArrowLeft: "left", a: "left",
    ArrowRight: "right", d: "right",
    " ": "fire",
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "p") {
      if (phase() === "playing" || phase() === "paused") togglePause();
      return;
    }
    const k = KEYMAP[e.key];
    if (k) {
      e.preventDefault();
      keys[k] = true;
      if (phase() === "ready" || phase() === "over") start(diffIdx());
    }
  };
  const onKeyUp = (e: KeyboardEvent) => {
    const k = KEYMAP[e.key];
    if (k) keys[k] = false;
  };
  window.addEventListener("keydown", onKey);
  window.addEventListener("keyup", onKeyUp);
  onCleanup(() => {
    window.removeEventListener("keydown", onKey);
    window.removeEventListener("keyup", onKeyUp);
    cancelAnimationFrame(raf);
  });

  const hold = (name: keyof typeof touch) => ({
    onPointerDown: (e: PointerEvent) => { e.preventDefault(); touch[name] = true; if (phase() === "ready" || phase() === "over") start(diffIdx()); },
    onPointerUp: () => { touch[name] = false; },
    onPointerLeave: () => { touch[name] = false; },
    onPointerCancel: () => { touch[name] = false; },
  });

  return (
    <main class="page">
      <header class="game-head">
        <h1>インベーダー</h1>
        <p>迫る敵編隊を撃ち落とすシューティング。全滅で次ウェーブ、地上に届かれると敗北</p>
      </header>

      <nav class="toolbar" aria-label="画面移動">
        <a class="btn btn--ghost" href={url("/")}>← ハブ</a>
      </nav>

      <div class="toolbar">
        <div class="seg" role="group" aria-label="難易度">
          <For each={IV_DIFFICULTIES}>
            {(d, i) => (
              <button
                type="button"
                data-diff={i()}
                aria-pressed={diffIdx() === i() ? "true" : "false"}
                disabled={phase() === "playing" || phase() === "paused"}
                onClick={() => selectDiff(i())}
              >
                {d.label}
              </button>
            )}
          </For>
        </div>
        <button class="btn btn--primary" type="button" onClick={() => start(diffIdx())}>
          {phase() === "playing" ? "最初から" : "スタート"}
        </button>
        <button class="btn" type="button" onClick={togglePause} disabled={phase() !== "playing" && phase() !== "paused"}>
          {phase() === "paused" ? "再開" : "ポーズ"}
        </button>
      </div>

      <section class="stats" aria-label="記録">
        <div class="stat"><div class="label">スコア</div><div class="value">{hud().score}</div></div>
        <div class="stat"><div class="label">ライフ</div><div class="value">{hud().lives}</div></div>
        <div class="stat"><div class="label">ウェーブ</div><div class="value">{hud().wave}</div></div>
        <div class="stat"><div class="label">残り敵</div><div class="value">{hud().left}</div></div>
      </section>

      <Show when={phase() === "over"}>
        <div class="game-banner">
          <div>
            <div class="msg">ゲームオーバー。スコア {hud().score}、ウェーブ {hud().wave} まで到達。</div>
            <div class="sub">記録はこのブラウザに保存されます。</div>
          </div>
          <div class="spacer" />
          <button class="btn btn--primary" type="button" onClick={() => start(diffIdx())}>もう一度</button>
        </div>
      </Show>
      <Show when={phase() === "paused"}>
        <div class="game-banner">
          <div><div class="msg">ポーズ中です。</div></div>
          <div class="spacer" />
          <button class="btn btn--primary" type="button" onClick={togglePause}>再開</button>
        </div>
      </Show>

      <div class="board-frame">
        <canvas
          ref={(el) => { canvas = el; draw(); }}
          class="pg-canvas"
          width={IV_W}
          height={IV_H}
          aria-label="インベーダーのフィールド"
        />
      </div>

      <div class="as-pad" role="group" aria-label="タッチ操作">
        <button type="button" data-btn="left" aria-label="左へ移動" {...hold("left")}>◀</button>
        <button type="button" data-btn="right" aria-label="右へ移動" {...hold("right")}>▶</button>
        <button type="button" data-btn="fire" aria-label="発射" {...hold("fire")}>発射</button>
      </div>

      <details class="panel">
        <summary>遊び方 <span class="chev">▼</span></summary>
        <div class="body">
          <p>←→（A/D）で移動、スペースで発射。Pでポーズ。画面下のボタンでも操作できます。弾は同時1発だけです。</p>
          <p>敵を全滅させると次のウェーブが始まり、少し速く・低くなります。敵弾に3回当たるか、編隊が地上ラインに届くとゲームオーバーです。</p>
          <p>難易度で編隊の速度と敵弾の頻度が変わります。</p>
        </div>
      </details>
    </main>
  );
}
