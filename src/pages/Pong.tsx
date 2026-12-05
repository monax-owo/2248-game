// ポン ゲーム画面（ルート: /pong）
// ロジックは src/games/pong.ts。Canvas 描画、操作はマウス/タッチ/キー。
import { createSignal, For, Show, onCleanup } from "solid-js";
import { url } from "../link.js";
import {
  PG_W, PG_H, PG_PADDLE_W, PG_PADDLE_X, PG_WIN_SCORE, PG_DIFFICULTIES,
  createGame, stepGame,
} from "../games/pong.js";
import type { PgState } from "../games/pong.js";
import { loadRecord, saveRecord } from "../games/records.js";

type Phase = "ready" | "playing" | "paused" | "over";
interface PgBest { plays: number; wins: number }

export default function Pong() {
  const [diffIdx, setDiffIdx] = createSignal(1);
  const diff = () => PG_DIFFICULTIES[diffIdx()];
  const [phase, setPhase] = createSignal<Phase>("ready");
  const [score, setScore] = createSignal({ p: 0, c: 0 });
  const [winner, setWinner] = createSignal<"player" | "cpu" | null>(null);
  const [records, setRecords] = createSignal<Record<string, PgBest>>(
    loadRecord<Record<string, PgBest>>("pong", "best", {})
  );
  const rec = () => records()[diff().id];

  let canvas: HTMLCanvasElement | undefined;
  let state: PgState = createGame(PG_DIFFICULTIES[1]);
  let raf = 0;
  let lastTs = 0;
  let targetY: number | null = null;
  let keyDir = 0;
  let colors = { bg: "#222", ink: "#fff", accent: "#4af", soft: "#888" };
  let colorTheme = "";

  function readColors(): void {
    const theme = document.documentElement.dataset.theme ?? "";
    if (theme === colorTheme && colorTheme !== "") return;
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
    ctx.fillRect(0, 0, PG_W, PG_H);
    ctx.strokeStyle = colors.soft;
    ctx.setLineDash([6, 8]);
    ctx.beginPath();
    ctx.moveTo(PG_W / 2, 0);
    ctx.lineTo(PG_W / 2, PG_H);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = colors.ink;
    ctx.font = "700 28px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(String(state.playerScore), PG_W / 2 - 36, 40);
    ctx.fillText(String(state.cpuScore), PG_W / 2 + 36, 40);
    // パドル
    ctx.fillStyle = colors.accent;
    ctx.fillRect(PG_PADDLE_X, state.playerY - state.paddleH / 2, PG_PADDLE_W, state.paddleH);
    ctx.fillStyle = colors.soft;
    ctx.fillRect(PG_W - PG_PADDLE_X - PG_PADDLE_W, state.cpuY - state.paddleH / 2, PG_PADDLE_W, state.paddleH);
    // ボール
    ctx.fillStyle = colors.ink;
    ctx.beginPath();
    ctx.arc(state.ball.x, state.ball.y, 7, 0, Math.PI * 2);
    ctx.fill();
  }

  function loop(ts: number): void {
    if (phase() !== "playing") return;
    const dt = Math.min(0.033, lastTs ? (ts - lastTs) / 1000 : 0.016);
    lastTs = ts;
    if (keyDir !== 0) {
      const base = targetY ?? state.playerY;
      targetY = Math.max(0, Math.min(PG_H, base + keyDir * 460 * dt));
    }
    stepGame(state, diff(), dt, targetY);
    setScore({ p: state.playerScore, c: state.cpuScore });
    draw();
    if (state.phase === "over") {
      setWinner(state.winner);
      setPhase("over");
      const id = diff().id;
      const prev = records()[id] ?? { plays: 0, wins: 0 };
      const next: PgBest = { plays: prev.plays + 1, wins: prev.wins + (state.winner === "player" ? 1 : 0) };
      const all = { ...records(), [id]: next };
      setRecords(all);
      saveRecord("pong", "best", all);
      return;
    }
    raf = requestAnimationFrame(loop);
  }

  function start(idx: number): void {
    cancelAnimationFrame(raf);
    setDiffIdx(idx);
    state = createGame(PG_DIFFICULTIES[idx]);
    targetY = null;
    setScore({ p: 0, c: 0 });
    setWinner(null);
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
    state = createGame(PG_DIFFICULTIES[idx]);
    setScore({ p: 0, c: 0 });
    setPhase("ready");
    draw();
  }

  function pointerY(e: PointerEvent): void {
    if (!canvas) return;
    const r = canvas.getBoundingClientRect();
    targetY = ((e.clientY - r.top) / r.height) * PG_H;
  }

  const onKey = (e: KeyboardEvent) => {
    if (e.key === "ArrowUp" || e.key === "w") { keyDir = -1; e.preventDefault(); }
    else if (e.key === "ArrowDown" || e.key === "s") { keyDir = 1; e.preventDefault(); }
    else if (e.key === " " || e.key === "p") {
      e.preventDefault();
      if (phase() === "ready" || phase() === "over") start(diffIdx());
      else togglePause();
    }
  };
  const onKeyUp = (e: KeyboardEvent) => {
    if (["ArrowUp", "ArrowDown", "w", "s"].includes(e.key)) keyDir = 0;
  };
  window.addEventListener("keydown", onKey);
  window.addEventListener("keyup", onKeyUp);
  onCleanup(() => {
    window.removeEventListener("keydown", onKey);
    window.removeEventListener("keyup", onKeyUp);
    cancelAnimationFrame(raf);
  });


  return (
    <main class="page">
      <header class="game-head">
        <h1>ポン</h1>
        <p>左のパドルを操作してCPUと打ち合う、元祖ボールゲーム。{PG_WIN_SCORE}点先取で勝ち</p>
      </header>

      <nav class="toolbar" aria-label="画面移動">
        <a class="btn btn--ghost" href={url("/")}>← ハブ</a>
      </nav>

      <div class="toolbar">
        <div class="seg" role="group" aria-label="難易度">
          <For each={PG_DIFFICULTIES}>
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
        <div class="stat"><div class="label">あなた</div><div class="value">{score().p}</div></div>
        <div class="stat"><div class="label">CPU</div><div class="value">{score().c}</div></div>
        <div class="stat"><div class="label">対戦数</div><div class="value">{rec()?.plays ?? 0} 回</div></div>
        <div class="stat"><div class="label">勝利数</div><div class="value">{rec()?.wins ?? 0} 回</div></div>
      </section>

      <Show when={phase() === "over"}>
        <div class="game-banner">
          <div>
            <div class="msg">{winner() === "player" ? "勝ち！" : "負け…"} {score().p} - {score().c} でした。</div>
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
          width={PG_W}
          height={PG_H}
          onPointerMove={pointerY}
          onPointerDown={pointerY}
          aria-label="ポンのフィールド。マウス・タッチ・上下キーで左パドルを操作します"
        />
      </div>

      <details class="panel">
        <summary>遊び方 <span class="chev">▼</span></summary>
        <div class="body">
          <p>マウスやタッチで左パドルを上下に動かし、ボールを打ち返してください。上下キー（W/S）でも操作できます。スペースでスタート/ポーズ。</p>
          <p>パドルの当たる位置でボールの角度が変わります。{PG_WIN_SCORE}点先取で勝ちです。難易度でボールの速度とCPUの追随精度が変わります。</p>
        </div>
      </details>
    </main>
  );
}
