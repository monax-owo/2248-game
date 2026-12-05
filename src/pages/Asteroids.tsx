// アステロイド ゲーム画面（ルート: /asteroids）
// ロジックは src/games/asteroids.ts。Canvas 描画。
// 操作: ←→/AD 回転、↑/W 推進、スペース 発射。タッチボタン併設。
import { createSignal, For, Show, onCleanup } from "solid-js";
import { url } from "../link.js";
import {
  AS_W, AS_H, AS_ROCK_R, AS_DIFFICULTIES, createGame, stepGame,
} from "../games/asteroids.js";
import type { AsInput, AsState } from "../games/asteroids.js";
import { loadRecord, saveRecord } from "../games/records.js";

type Phase = "ready" | "playing" | "paused" | "over";
interface AsBest { bestScore: number; bestWave: number; plays: number }

export default function Asteroids() {
  const [diffIdx, setDiffIdx] = createSignal(1);
  const diff = () => AS_DIFFICULTIES[diffIdx()];
  const [phase, setPhase] = createSignal<Phase>("ready");
  const [hud, setHud] = createSignal({ score: 0, lives: 3, wave: 1 });
  const [records, setRecords] = createSignal<Record<string, AsBest>>(
    loadRecord<Record<string, AsBest>>("asteroids", "best", {})
  );
  const rec = () => records()[diff().id];

  let canvas: HTMLCanvasElement | undefined;
  let state: AsState = createGame(AS_DIFFICULTIES[1]);
  let raf = 0;
  let lastTs = 0;
  const keys = { left: false, right: false, thrust: false, fire: false };
  const touch = { left: false, right: false, thrust: false, fire: false };
  let colors = { bg: "#20242c", ink: "#f2f2f2", accent: "#4a90d9", soft: "#9aa" };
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
    };
  }

  function draw(): void {
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    readColors();
    ctx.fillStyle = colors.bg;
    ctx.fillRect(0, 0, AS_W, AS_H);
    // 岩（多角形）
    ctx.strokeStyle = colors.soft;
    ctx.lineWidth = 2;
    for (const r of state.rocks) {
      const rad = AS_ROCK_R[r.size];
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = r.rot + (i / 8) * Math.PI * 2;
        const rr = rad * (0.82 + ((i * 37 + r.size * 13) % 10) / 38);
        const px = r.x + Math.cos(a) * rr;
        const py = r.y + Math.sin(a) * rr;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }
    // 弾
    ctx.fillStyle = colors.ink;
    for (const b of state.bullets) {
      ctx.beginPath();
      ctx.arc(b.x, b.y, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
    // 自機（無敵中は点滅）
    const blink = state.invincible > 0 && Math.floor(state.invincible * 9) % 2 === 0;
    if (state.phase === "playing" && !blink) {
      const s = state.ship;
      ctx.strokeStyle = colors.accent;
      ctx.lineWidth = 2;
      ctx.beginPath();
      const nose = { x: s.x + Math.cos(s.angle) * 13, y: s.y + Math.sin(s.angle) * 13 };
      const left = { x: s.x + Math.cos(s.angle + 2.5) * 10, y: s.y + Math.sin(s.angle + 2.5) * 10 };
      const right = { x: s.x + Math.cos(s.angle - 2.5) * 10, y: s.y + Math.sin(s.angle - 2.5) * 10 };
      ctx.moveTo(nose.x, nose.y);
      ctx.lineTo(left.x, left.y);
      ctx.lineTo(right.x, right.y);
      ctx.closePath();
      ctx.stroke();
      if (keys.thrust || touch.thrust) {
        ctx.strokeStyle = colors.soft;
        ctx.beginPath();
        ctx.moveTo(s.x + Math.cos(s.angle + Math.PI) * 10, s.y + Math.sin(s.angle + Math.PI) * 10);
        ctx.lineTo(s.x + Math.cos(s.angle + Math.PI) * 17, s.y + Math.sin(s.angle + Math.PI) * 17);
        ctx.stroke();
      }
    }
  }

  function currentInput(): AsInput {
    return {
      rotate: (keys.left || touch.left ? -1 : 0) + (keys.right || touch.right ? 1 : 0),
      thrust: keys.thrust || touch.thrust,
      fire: keys.fire || touch.fire,
    };
  }

  function loop(ts: number): void {
    if (phase() !== "playing") return;
    const dt = Math.min(0.033, lastTs ? (ts - lastTs) / 1000 : 0.016);
    lastTs = ts;
    stepGame(state, diff(), dt, currentInput());
    setHud({ score: state.score, lives: state.lives, wave: state.wave });
    draw();
    if (state.phase === "over") {
      setPhase("over");
      const id = diff().id;
      const prev = records()[id] ?? { bestScore: 0, bestWave: 0, plays: 0 };
      const next: AsBest = {
        bestScore: Math.max(prev.bestScore, state.score),
        bestWave: Math.max(prev.bestWave, state.wave),
        plays: prev.plays + 1,
      };
      const all = { ...records(), [id]: next };
      setRecords(all);
      saveRecord("asteroids", "best", all);
      return;
    }
    raf = requestAnimationFrame(loop);
  }

  function start(idx: number): void {
    cancelAnimationFrame(raf);
    setDiffIdx(idx);
    state = createGame(AS_DIFFICULTIES[idx]);
    setHud({ score: 0, lives: 3, wave: 1 });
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
    state = createGame(AS_DIFFICULTIES[idx]);
    setHud({ score: 0, lives: 3, wave: 1 });
    setPhase("ready");
    draw();
  }

  const KEYMAP: Record<string, keyof typeof keys> = {
    ArrowLeft: "left", a: "left",
    ArrowRight: "right", d: "right",
    ArrowUp: "thrust", w: "thrust",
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
        <h1>アステロイド</h1>
        <p>自機を回転・推進させ、弾で岩を割るシューティング。岩は大→中→小に分裂</p>
      </header>

      <nav class="toolbar" aria-label="画面移動">
        <a class="btn btn--ghost" href={url("/")}>← ハブ</a>
      </nav>

      <div class="toolbar">
        <div class="seg" role="group" aria-label="難易度">
          <For each={AS_DIFFICULTIES}>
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
        <div class="stat"><div class="label">ベスト</div><div class="value">{rec()?.bestScore ?? 0}</div></div>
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
          width={AS_W}
          height={AS_H}
          aria-label="アステロイドのフィールド"
        />
      </div>

      <div class="as-pad" role="group" aria-label="タッチ操作">
        <button type="button" data-btn="left" aria-label="左回転" {...hold("left")}>◀</button>
        <button type="button" data-btn="right" aria-label="右回転" {...hold("right")}>▶</button>
        <button type="button" data-btn="thrust" aria-label="推進" {...hold("thrust")}>▲</button>
        <button type="button" data-btn="fire" aria-label="発射" {...hold("fire")}>発射</button>
      </div>

      <details class="panel">
        <summary>遊び方 <span class="chev">▼</span></summary>
        <div class="body">
          <p>←→（A/D）で回転、↑（W）で推進、スペースで発射。Pでポーズ。画面下のボタンでも操作できます。</p>
          <p>岩に弾を当てると分裂し、小さくなるほど高得点です。岩にぶつかるとライフが減り、3回でゲームオーバー。全ての岩を消すと次のウェーブが始まります。</p>
          <p>難易度で初期の岩の数と速度が変わります。</p>
        </div>
      </details>
    </main>
  );
}
