// 倉庫番 ゲーム画面（ルート: /sokoban）
// ロジックとレベル定義は src/games/sokoban.ts。
import { createSignal, onCleanup, For, Show } from "solid-js";
import { url } from "../link.js";
import {
  SOKOBAN_DIFFICULTIES, parseLevel, movePlayer, isCleared, hasDeadlock,
} from "../games/sokoban.js";
import type { SokobanState, SokobanDirection } from "../games/sokoban.js";
import { loadRecord, saveRecord } from "../games/records.js";

interface Progress { [diffId: string]: number; } // 解放済みレベル数

export default function Sokoban() {
  const [diffIdx, setDiffIdx] = createSignal(0);
  const [levelIdx, setLevelIdx] = createSignal(0);
  const diff = () => SOKOBAN_DIFFICULTIES[diffIdx()];
  const level = () => diff().levels[levelIdx()];
  const [state, setState] = createSignal<SokobanState>(parseLevel(diff().levels[0].map));
  const [history, setHistory] = createSignal<SokobanState[]>([]);
  const [moves, setMoves] = createSignal(0);
  const [pushes, setPushes] = createSignal(0);
  const [progress, setProgress] = createSignal<Progress>(
    loadRecord<Progress>("sokoban", "progress", {})
  );
  const [bests, setBests] = createSignal<Record<string, number>>(
    loadRecord<Record<string, number>>("sokoban", "best", {})
  );
  const cleared = () => isCleared(state());
  const deadlocked = () => !cleared() && hasDeadlock(state());
  const unlocked = () => Math.min(diff().levels.length, (progress()[diff().id] ?? 1));
  const bestKey = () => diff().id + ":" + levelIdx();
  const best = () => bests()[bestKey()];
  const isLastLevel = () => levelIdx() === diff().levels.length - 1;

  function loadLevel(dIdx: number, lIdx: number): void {
    setDiffIdx(dIdx);
    setLevelIdx(lIdx);
    setState(parseLevel(SOKOBAN_DIFFICULTIES[dIdx].levels[lIdx].map));
    setHistory([]);
    setMoves(0);
    setPushes(0);
  }

  function doMove(dir: SokobanDirection): void {
    if (cleared()) return;
    const res = movePlayer(state(), dir);
    if (!res.moved) return;
    setHistory((h) => [...h, state()]);
    setState(res.state);
    const m = moves() + 1;
    setMoves(m);
    if (res.pushed) setPushes((p) => p + 1);
    if (isCleared(res.state)) {
      // 次レベルを解放し、ベスト（最小手数）を記録
      const next = { ...progress(), [diff().id]: Math.max(progress()[diff().id] ?? 1, levelIdx() + 2) };
      setProgress(next);
      saveRecord("sokoban", "progress", next);
      const key = bestKey();
      if (bests()[key] == null || m < bests()[key]) {
        const all = { ...bests(), [key]: m };
        setBests(all);
        saveRecord("sokoban", "best", all);
      }
    }
  }

  function undo(): void {
    const h = history();
    if (!h.length) return;
    setState(h[h.length - 1]);
    setHistory(h.slice(0, -1));
    setMoves((m) => Math.max(0, m - 1));
  }

  function onKey(e: KeyboardEvent): void {
    const map: Record<string, SokobanDirection> = {
      ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down",
      a: "left", d: "right", w: "up", s: "down",
    };
    const dir = map[e.key];
    if (dir) {
      doMove(dir);
      e.preventDefault();
    }
  }
  window.addEventListener("keydown", onKey);
  onCleanup(() => window.removeEventListener("keydown", onKey));

  let touchStart: { x: number; y: number } | null = null;

  const cells = () => {
    const s = state();
    const out: { kind: string; label: string }[] = [];
    for (let i = 0; i < s.width * s.height; i++) {
      if (s.walls.has(i)) out.push({ kind: "wall", label: "" });
      else if (i === s.player) out.push({ kind: s.goals.has(i) ? "player goal" : "player", label: "" });
      else if (s.boxes.includes(i)) out.push({ kind: s.goals.has(i) ? "box ongoal" : "box", label: "" });
      else if (s.goals.has(i)) out.push({ kind: "goal", label: "" });
      else out.push({ kind: "floor", label: "" });
    }
    return out;
  };

  return (
    <main class="page">
      <header class="game-head">
        <h1>倉庫番</h1>
        <p>箱を押して、全部のゴールへ運ぶ</p>
      </header>

      <nav class="toolbar" aria-label="画面移動">
        <a class="btn btn--ghost" href={url("/")}>← ハブ</a>
      </nav>

      <div class="toolbar">
        <div class="seg" role="group" aria-label="難易度">
          <For each={SOKOBAN_DIFFICULTIES}>
            {(d, i) => (
              <button
                type="button"
                data-diff={i()}
                aria-pressed={diffIdx() === i() ? "true" : "false"}
                onClick={() => { if (diffIdx() !== i()) loadLevel(i(), 0); }}
              >
                {d.label}
              </button>
            )}
          </For>
        </div>
        <div class="seg" role="group" aria-label="レベル">
          <For each={diff().levels}>
            {(lv, i) => (
              <button
                type="button"
                data-level={i()}
                disabled={i() >= unlocked()}
                aria-pressed={levelIdx() === i() ? "true" : "false"}
                onClick={() => { if (levelIdx() !== i()) loadLevel(diffIdx(), i()); }}
              >
                {lv.name}
              </button>
            )}
          </For>
        </div>
      </div>

      <section class="stats" aria-label="記録">
        <div class="stat"><div class="label">手数</div><div class="value">{moves()}</div></div>
        <div class="stat"><div class="label">押した回数</div><div class="value">{pushes()}</div></div>
        <div class="stat"><div class="label">ベスト</div><div class="value">{best() != null ? best() + " 手" : "―"}</div></div>
      </section>

      <Show when={cleared()}>
        <div class="game-banner">
          <div>
            <div class="msg">クリア！ {moves()} 手で片付けました。</div>
            <div class="sub">
              {isLastLevel() ? "この難易度は全レベル制覇です。" : "次のレベルが解放されました。"}
            </div>
          </div>
          <div class="spacer" />
          <Show when={!isLastLevel()}>
            <button class="btn btn--primary" type="button" onClick={() => loadLevel(diffIdx(), levelIdx() + 1)}>
              次のレベルへ
            </button>
          </Show>
        </div>
      </Show>
      <Show when={deadlocked()}>
        <div class="game-banner">
          <div>
            <div class="msg">行き詰まりました</div>
            <div class="sub">箱が角に詰まっています。1手戻すかリセットしてください。</div>
          </div>
          <div class="spacer" />
          <button class="btn" type="button" onClick={undo}>↩ 1手戻す</button>
        </div>
      </Show>

      <div class="board-frame">
        <div
          class="sokoban-board"
          style={{ "grid-template-columns": "repeat(" + state().width + ", 1fr)" }}
          onPointerDown={(e) => { touchStart = { x: e.clientX, y: e.clientY }; }}
          onPointerUp={(e) => {
            if (!touchStart) return;
            const dx = e.clientX - touchStart.x;
            const dy = e.clientY - touchStart.y;
            touchStart = null;
            if (Math.abs(dx) < 20 && Math.abs(dy) < 20) return;
            if (Math.abs(dx) > Math.abs(dy)) doMove(dx > 0 ? "right" : "left");
            else doMove(dy > 0 ? "down" : "up");
          }}
        >
          <For each={cells()}>
            {(c) => <div class={["sk-cell", c.kind]} aria-hidden="true" />}
          </For>
        </div>
      </div>

      <div class="toolbar">
        <button class="btn" type="button" disabled={!history().length} onClick={undo}>↩ 1手戻す</button>
        <button class="btn" type="button" onClick={() => loadLevel(diffIdx(), levelIdx())}>リセット</button>
        <div class="tetris-controls" aria-label="移動ボタン">
          <button class="btn" type="button" onClick={() => doMove("left")} aria-label="左">◀</button>
          <button class="btn" type="button" onClick={() => doMove("up")} aria-label="上">▲</button>
          <button class="btn" type="button" onClick={() => doMove("down")} aria-label="下">▼</button>
          <button class="btn" type="button" onClick={() => doMove("right")} aria-label="右">▶</button>
        </div>
      </div>

      <details class="panel">
        <summary>遊び方 <span class="chev">▼</span></summary>
        <div class="body">
          <p>矢印キー／スワイプ／ボタンでプレイヤーを動かし、箱を押して全部のゴール（丸印）へ載せればクリアです。箱は引けません。2つ同時には押せません。</p>
          <p>箱を壁際の角に押し込んでしまうと詰みます。その場合は「1手戻す」かリセットを使ってください。クリアすると次のレベルが解放されます。</p>
        </div>
      </details>
    </main>
  );
}
