// 2048 ゲーム画面（ルート: /2048）
// ロジックは src/games/g2048.ts。タイルの配色は 2248 と同じパレット変数を使う。
import { createSignal, onCleanup, For, Show } from "solid-js";
import { url } from "../link.js";
import {
  G2048_DIFFICULTIES, initialBoard, move, spawn, canMove, maxTile,
} from "../games/g2048.js";
import type { Direction } from "../games/g2048.js";
import { loadRecord, saveRecord } from "../games/records.js";

export default function Game2048() {
  const [diffIdx, setDiffIdx] = createSignal(1); // ふつう 5×5
  const diff = () => G2048_DIFFICULTIES[diffIdx()];
  const size = () => diff().size;
  const [board, setBoard] = createSignal<number[]>([]);
  const [score, setScore] = createSignal(0);
  const [prev, setPrev] = createSignal<{ board: number[]; score: number } | null>(null);
  const [wonShown, setWonShown] = createSignal(false);
  const [over, setOver] = createSignal(false);
  const [bests, setBests] = createSignal<Record<string, number>>(
    loadRecord<Record<string, number>>("g2048", "best", {})
  );
  const best = () => Math.max(bests()[diff().id] ?? 0, score());
  const won = () => maxTile(board()) >= 2048;

  function saveBest(s: number): void {
    const id = diff().id;
    if (s > (bests()[id] ?? 0)) {
      const all = { ...bests(), [id]: s };
      setBests(all);
      saveRecord("g2048", "best", all);
    }
  }

  function newGame(idx: number): void {
    setDiffIdx(idx);
    setBoard(initialBoard(G2048_DIFFICULTIES[idx].size));
    setScore(0);
    setPrev(null);
    setWonShown(false);
    setOver(false);
  }
  newGame(1);

  function doMove(dir: Direction): void {
    if (over()) return;
    const res = move(board(), size(), dir);
    if (!res.moved) return;
    setPrev({ board: board(), score: score() });
    const withSpawn = spawn(res.board);
    setBoard(withSpawn);
    const s = score() + res.gained;
    setScore(s);
    saveBest(s);
    if (!canMove(withSpawn, size())) setOver(true);
  }

  function undo(): void {
    const p = prev();
    if (!p) return;
    setBoard(p.board);
    setScore(p.score);
    setPrev(null);
    setOver(false);
  }

  function onKey(e: KeyboardEvent): void {
    const map: Record<string, Direction> = {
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

  /* スワイプ */
  let touchStart: { x: number; y: number } | null = null;
  function onPointerDown(e: PointerEvent): void {
    touchStart = { x: e.clientX, y: e.clientY };
  }
  function onPointerUp(e: PointerEvent): void {
    if (!touchStart) return;
    const dx = e.clientX - touchStart.x;
    const dy = e.clientY - touchStart.y;
    touchStart = null;
    if (Math.abs(dx) < 24 && Math.abs(dy) < 24) return;
    if (Math.abs(dx) > Math.abs(dy)) doMove(dx > 0 ? "right" : "left");
    else doMove(dy > 0 ? "down" : "up");
  }

  return (
    <main class="page">
      <header class="game-head">
        <h1>2048</h1>
        <p>同じ数字を重ねて、2048を目指す</p>
      </header>

      <nav class="toolbar" aria-label="画面移動">
        <a class="btn btn--ghost" href={url("/")}>← ハブ</a>
      </nav>

      <div class="toolbar">
        <div class="seg" role="group" aria-label="難易度">
          <For each={G2048_DIFFICULTIES}>
            {(d, i) => (
              <button
                type="button"
                data-diff={i()}
                aria-pressed={diffIdx() === i() ? "true" : "false"}
                onClick={() => { if (diffIdx() !== i()) newGame(i()); }}
              >
                {d.label}
              </button>
            )}
          </For>
        </div>
        <button class="btn btn--primary" type="button" onClick={() => newGame(diffIdx())}>
          新しいゲーム
        </button>
      </div>

      <section class="stats" aria-label="スコア">
        <div class="stat"><div class="label">スコア</div><div class="value">{score().toLocaleString()}</div></div>
        <div class="stat"><div class="label">ベスト</div><div class="value">{best().toLocaleString()}</div></div>
        <div class="stat"><div class="label">最大タイル</div><div class="value">{maxTile(board()).toLocaleString()}</div></div>
      </section>

      <Show when={won() && !wonShown()}>
        <div class="game-banner">
          <div>
            <div class="msg">🎉 2048 到達！</div>
            <div class="sub">このまま続けることもできます。</div>
          </div>
          <div class="spacer" />
          <button class="btn btn--primary" type="button" onClick={() => setWonShown(true)}>
            続ける
          </button>
        </div>
      </Show>
      <Show when={over()}>
        <div class="game-banner">
          <div>
            <div class="msg">ゲームオーバー</div>
            <div class="sub">最終スコア {score().toLocaleString()} 点です。</div>
          </div>
          <div class="spacer" />
          <button class="btn btn--primary" type="button" onClick={() => newGame(diffIdx())}>
            もう一度
          </button>
        </div>
      </Show>

      <div class="board-frame">
        <div
          class="g2048-board"
          style={{ "grid-template-columns": "repeat(" + size() + ", 1fr)" }}
          onPointerDown={onPointerDown}
          onPointerUp={onPointerUp}
        >
          <For each={board()}>
            {(v) => {
              const exp = v === 0 ? 0 : Math.round(Math.log2(v));
              return (
                <div
                  class={["tile", { filled: v !== 0 }]}
                  data-exp={v === 0 ? undefined : String((exp - 1) % 12 + 1)}
                  data-pattern={v === 0 ? undefined : String((exp - 1) % 4)}
                  data-digits={v === 0 ? undefined : String(String(v).length)}
                >
                  <span class="num">{v === 0 ? "" : v.toLocaleString()}</span>
                </div>
              );
            }}
          </For>
        </div>
      </div>

      <div class="tetris-controls" aria-label="移動ボタン">
        <button class="btn" type="button" onClick={() => doMove("left")} aria-label="左">◀</button>
        <button class="btn" type="button" onClick={() => doMove("up")} aria-label="上">▲</button>
        <button class="btn" type="button" onClick={() => doMove("down")} aria-label="下">▼</button>
        <button class="btn" type="button" onClick={() => doMove("right")} aria-label="右">▶</button>
        <button class="btn" type="button" disabled={!prev()} onClick={undo}>↩ 1手戻す</button>
      </div>

      <details class="panel">
        <summary>遊び方 <span class="chev">▼</span></summary>
        <div class="body">
          <p>矢印キー／スワイプ／ボタンで盤面全体を倒すと、タイルが滑って同じ数字同士が合体します。動かすたびに新しいタイル（2か4）が1つ現れます。</p>
          <p>2048のタイルを作れば目標達成です。空きマスがなくなり、合体もできなくなるとゲームオーバーです。</p>
          <p>難易度は盤面サイズです。小さい盤面ほど早く詰まります。</p>
        </div>
      </details>
    </main>
  );
}
