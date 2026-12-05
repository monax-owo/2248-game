// スネーク ゲーム画面（ルート: /snake）
// ロジックは src/games/snake.ts。操作: キーボード / スワイプ / 方向ボタン。
import { createSignal, For, Show, onCleanup } from "solid-js";
import { url } from "../link.js";
import {
  SN_COLS, SN_ROWS, SN_DIFFICULTIES, createGame, stepGame,
} from "../games/snake.js";
import type { SnDir, SnState } from "../games/snake.js";
import { loadRecord, saveRecord } from "../games/records.js";

export default function Snake() {
  const [diffIdx, setDiffIdx] = createSignal(1);
  const diff = () => SN_DIFFICULTIES[diffIdx()];
  const [state, setState] = createSignal<SnState>(createGame());
  const [phase, setPhase] = createSignal<"ready" | "playing" | "paused" | "over">("ready");
  const [bests, setBests] = createSignal<Record<string, number>>(
    loadRecord<Record<string, number>>("snake", "best", {})
  );
  let pendingDir: SnDir = "right";
  let timer: ReturnType<typeof setInterval> | undefined;
  let touchStart: { x: number; y: number } | null = null;

  const best = () => bests()[diff().id];

  function stopTimer(): void {
    if (timer) { clearInterval(timer); timer = undefined; }
  }
  function startTimer(): void {
    stopTimer();
    timer = setInterval(tick, diff().tickMs);
  }
  function tick(): void {
    const next = stepGame(state(), pendingDir);
    setState(next);
    if (!next.alive || next.won) {
      setPhase("over");
      stopTimer();
      const id = diff().id;
      if (best() == null || next.score > best()!) {
        const all = { ...bests(), [id]: next.score };
        setBests(all);
        saveRecord("snake", "best", all);
      }
    }
  }

  function start(): void {
    setState(createGame());
    pendingDir = "right";
    setPhase("playing");
    startTimer();
  }
  function togglePause(): void {
    if (phase() === "playing") { setPhase("paused"); stopTimer(); }
    else if (phase() === "paused") { setPhase("playing"); startTimer(); }
  }
  function setDiff(idx: number): void {
    setDiffIdx(idx);
    stopTimer();
    setState(createGame());
    pendingDir = "right";
    setPhase("ready");
  }
  function turn(d: SnDir): void {
    if (phase() === "ready") { start(); }
    if (phase() === "playing") pendingDir = d;
  }

  const onKey = (e: KeyboardEvent) => {
    const map: Record<string, SnDir> = {
      ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right",
      w: "up", s: "down", a: "left", d: "right",
    };
    if (e.key === " ") { e.preventDefault(); if (phase() === "ready" || phase() === "over") start(); else togglePause(); return; }
    const d = map[e.key];
    if (d) { e.preventDefault(); turn(d); }
  };
  window.addEventListener("keydown", onKey);
  onCleanup(() => window.removeEventListener("keydown", onKey));
  onCleanup(stopTimer);

  const cellKind = (x: number, y: number): string => {
    const s = state();
    if (s.food.x === x && s.food.y === y) return "food";
    const idx = s.snake.findIndex((p) => p.x === x && p.y === y);
    if (idx === 0) return "head";
    if (idx > 0) return "body";
    return "";
  };
  const cells = () => {
    const out: { x: number; y: number }[] = [];
    for (let y = 0; y < SN_ROWS; y++) for (let x = 0; x < SN_COLS; x++) out.push({ x, y });
    return out;
  };

  return (
    <main class="page">
      <header class="game-head">
        <h1>スネーク</h1>
        <p>餌を食べて伸びる。壁と自分の体に当たらないように</p>
      </header>

      <nav class="toolbar" aria-label="画面移動">
        <a class="btn btn--ghost" href={url("/")}>← ハブ</a>
      </nav>

      <div class="toolbar">
        <div class="seg" role="group" aria-label="難易度（速度）">
          <For each={SN_DIFFICULTIES}>
            {(d, i) => (
              <button
                type="button"
                data-diff={i()}
                aria-pressed={diffIdx() === i() ? "true" : "false"}
                onClick={() => { if (diffIdx() !== i()) setDiff(i()); }}
              >
                {d.label}
              </button>
            )}
          </For>
        </div>
        <Show when={phase() === "ready" || phase() === "over"}>
          <button class="btn btn--primary" type="button" onClick={start}>
            {phase() === "over" ? "もう一度" : "スタート"}
          </button>
        </Show>
        <Show when={phase() === "playing" || phase() === "paused"}>
          <button class="btn btn--primary" type="button" onClick={togglePause}>
            {phase() === "playing" ? "ポーズ" : "再開"}
          </button>
        </Show>
      </div>

      <section class="stats" aria-label="記録">
        <div class="stat"><div class="label">スコア</div><div class="value">{state().score}</div></div>
        <div class="stat"><div class="label">長さ</div><div class="value">{state().snake.length}</div></div>
        <div class="stat"><div class="label">ベスト</div><div class="value">{best() == null ? "―" : best()}</div></div>
      </section>

      <Show when={phase() === "over"}>
        <div class="game-banner">
          <div>
            <div class="msg">{state().won ? "盤面制覇！ " : "ゲームオーバー。"}スコア {state().score}</div>
            <div class="sub">記録はこのブラウザに保存されます。</div>
          </div>
          <div class="spacer" />
          <button class="btn btn--primary" type="button" onClick={start}>
            もう一度
          </button>
        </div>
      </Show>

      <div class="board-frame">
        <div
          class="sn-board"
          onTouchStart={(e) => { const t = e.touches[0]; touchStart = { x: t.clientX, y: t.clientY }; }}
          onTouchEnd={(e) => {
            if (!touchStart) return;
            const t = e.changedTouches[0];
            const dx = t.clientX - touchStart.x, dy = t.clientY - touchStart.y;
            touchStart = null;
            if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
            turn(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : (dy > 0 ? "down" : "up"));
          }}
        >
          <For each={cells()}>
            {(c) => <div class={["sn-cell", cellKind(c.x, c.y)]} data-kind={cellKind(c.x, c.y)} />}
          </For>
        </div>
      </div>

      <div class="sn-pad" role="group" aria-label="方向ボタン">
        <span />
        <button type="button" data-dir="up" aria-label="上" onClick={() => turn("up")}>▲</button>
        <span />
        <button type="button" data-dir="left" aria-label="左" onClick={() => turn("left")}>◀</button>
        <button type="button" data-dir="down" aria-label="下" onClick={() => turn("down")}>▼</button>
        <button type="button" data-dir="right" aria-label="右" onClick={() => turn("right")}>▶</button>
      </div>

      <details class="panel">
        <summary>遊び方 <span class="chev">▼</span></summary>
        <div class="body">
          <p>矢印キー／WASD、スワイプ、方向ボタンで進む方向を変えます。餌（丸）を食べると伸びてスコアが増えます。</p>
          <p>壁や自分の体にぶつかるとゲームオーバー。スペースキーでスタート／ポーズできます。難易度は進む速さです。</p>
        </div>
      </details>
    </main>
  );
}
