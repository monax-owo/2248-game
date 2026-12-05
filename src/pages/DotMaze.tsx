// ドットイート ゲーム画面（ルート: /dotmaze）
// ロジックは src/games/dotmaze.ts。操作: キーボード / スワイプ / 方向ボタン。
import { createSignal, For, Show, onCleanup } from "solid-js";
import { url } from "../link.js";
import {
  DM_DIFFICULTIES, parseMaze, createGame, stepPlayer, stepGhost,
  applyCatch, dmKey,
} from "../games/dotmaze.js";
import type { DmDir, DmState } from "../games/dotmaze.js";
import { loadRecord, saveRecord } from "../games/records.js";

type Phase = "ready" | "playing" | "paused" | "clear" | "over";
interface DmBest { plays: number; clears: number; bestScore: number }

const MAZE = parseMaze();
const TICK_MS = 140;

export default function DotMaze() {
  const [diffIdx, setDiffIdx] = createSignal(1);
  const diff = () => DM_DIFFICULTIES[diffIdx()];
  const [phase, setPhase] = createSignal<Phase>("ready");
  const [st, setSt] = createSignal<DmState>(createGame(DM_DIFFICULTIES[1]));
  const [records, setRecords] = createSignal<Record<string, DmBest>>(
    loadRecord<Record<string, DmBest>>("dotmaze", "best", {})
  );
  const rec = () => records()[diff().id];
  let timer: ReturnType<typeof setInterval> | undefined;
  let tickCount = 0;
  let recorded = false;
  let touchStart: { x: number; y: number } | null = null;

  // ロジック側が書き換えた state を画面へ反映するための再描画トリガ
  const bump = () => setSt((prev) => ({ ...prev }));
  const state = () => st();

  function stopTimer(): void {
    if (timer) { clearInterval(timer); timer = undefined; }
  }

  function finish(): void {
    stopTimer();
    setPhase(state().phase === "clear" ? "clear" : "over");
    if (recorded) return;
    recorded = true;
    const id = diff().id;
    const prev = records()[id] ?? { plays: 0, clears: 0, bestScore: 0 };
    const next: DmBest = {
      plays: prev.plays + 1,
      clears: prev.clears + (state().phase === "clear" ? 1 : 0),
      bestScore: Math.max(prev.bestScore, state().score),
    };
    const all = { ...records(), [id]: next };
    setRecords(all);
    saveRecord("dotmaze", "best", all);
  }

  function tick(): void {
    tickCount++;
    const s = state();
    stepPlayer(s);
    if (s.phase === "clear") { bump(); finish(); return; }
    if (applyCatch(s, diff())) { bump(); if (s.phase === "over") finish(); return; }
    if (tickCount % diff().ghostEveryTicks === 0) {
      for (const g of s.ghosts) stepGhost(s, g, diff());
      if (applyCatch(s, diff())) { bump(); if (s.phase === "over") finish(); return; }
    }
    bump();
  }

  function start(idx: number): void {
    stopTimer();
    setDiffIdx(idx);
    setSt(createGame(DM_DIFFICULTIES[idx]));
    tickCount = 0;
    recorded = false;
    setPhase("playing");
    bump();
    timer = setInterval(tick, TICK_MS);
  }

  function togglePause(): void {
    if (phase() === "playing") { setPhase("paused"); stopTimer(); }
    else if (phase() === "paused") { setPhase("playing"); timer = setInterval(tick, TICK_MS); }
  }

  function selectDiff(idx: number): void {
    if (phase() === "playing" || phase() === "paused") return;
    setDiffIdx(idx);
    setSt(createGame(DM_DIFFICULTIES[idx]));
    setPhase("ready");
    bump();
  }

  function turn(d: DmDir): void {
    if (phase() === "ready") { start(diffIdx()); }
    if (phase() === "playing" || phase() === "ready") state().nextDir = d;
  }

  const onKey = (e: KeyboardEvent) => {
    const map: Record<string, DmDir> = {
      ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right",
      w: "up", s: "down", a: "left", d: "right",
    };
    if (e.key === " ") {
      e.preventDefault();
      if (phase() === "ready" || phase() === "clear" || phase() === "over") start(diffIdx());
      else togglePause();
      return;
    }
    const d = map[e.key];
    if (d) { e.preventDefault(); turn(d); }
  };
  window.addEventListener("keydown", onKey);
  onCleanup(() => window.removeEventListener("keydown", onKey));
  onCleanup(stopTimer);

  const cells = Array.from({ length: MAZE.w * MAZE.h }, (_, i) => ({
    x: i % MAZE.w,
    y: Math.floor(i / MAZE.w),
  }));

  return (
    <main class="page">
      <header class="game-head">
        <h1>ドットイート</h1>
        <p>迷路のドットを全部食べるとクリア。ゴーストに触れるとミス（ライフ3つ）</p>
      </header>

      <nav class="toolbar" aria-label="画面移動">
        <a class="btn btn--ghost" href={url("/")}>← ハブ</a>
      </nav>

      <div class="toolbar">
        <div class="seg" role="group" aria-label="難易度">
          <For each={DM_DIFFICULTIES}>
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
        <div class="stat"><div class="label">スコア</div><div class="value">{st().score}</div></div>
        <div class="stat"><div class="label">残りドット</div><div class="value">{st().dots.size}</div></div>
        <div class="stat"><div class="label">ライフ</div><div class="value">{st().lives}</div></div>
        <div class="stat"><div class="label">クリア回数</div><div class="value">{rec()?.clears ?? 0} 回</div></div>
      </section>

      <Show when={phase() === "clear" || phase() === "over"}>
        <div class="game-banner">
          <div>
            <div class="msg">{phase() === "clear" ? "クリア！ 全ドット制覇。" : "ゲームオーバー。"} スコア {st().score} でした。</div>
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
        <div
          class="dm-board"
          style={{ "grid-template-columns": "repeat(" + MAZE.w + ", 1fr)" }}
          onTouchStart={(e) => {
            const t = e.touches[0];
            touchStart = { x: t.clientX, y: t.clientY };
          }}
          onTouchEnd={(e) => {
            if (!touchStart) return;
            const t = e.changedTouches[0];
            const dx = t.clientX - touchStart.x;
            const dy = t.clientY - touchStart.y;
            if (Math.max(Math.abs(dx), Math.abs(dy)) > 24) {
              turn(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : (dy > 0 ? "down" : "up"));
            }
            touchStart = null;
          }}
        >
          <For each={cells}>
            {(c) => {
              const k = dmKey(c.x, c.y);
              const isWallCell = MAZE.walls.has(k);
              return (
                <div class={["dm-cell", { wall: isWallCell }]}>
                  {!isWallCell && st().dots.has(k) ? <span class="dm-dot" /> : null}
                  {!isWallCell && st().player.x === c.x && st().player.y === c.y ? (
                    <span class="dm-player" data-dir={st().dir} />
                  ) : null}
                  {!isWallCell
                    ? st().ghosts.map((g, gi) =>
                        g.x === c.x && g.y === c.y ? <span class={"dm-ghost g" + gi} /> : null,
                      )
                    : null}
                </div>
              );
            }}
          </For>
        </div>
      </div>

      <div class="dm-pad" role="group" aria-label="方向ボタン">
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
          <p>矢印キー/WASD、スワイプ、方向ボタンで移動します。ドットを全部食べるとクリア、ゴーストに触れるとライフが減り、3回でゲームオーバーです。</p>
          <p>難易度でゴーストの数・速さ・追跡の賢さが変わります。</p>
        </div>
      </details>
    </main>
  );
}
