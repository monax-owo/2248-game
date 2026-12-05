// 氷のスライドパズル ゲーム画面（ルート: /iceslide）
// ロジックは src/games/iceslide.ts。
import { createSignal, For, Show, onCleanup } from "solid-js";
import { url } from "../link.js";
import {
  IS_DIFFICULTIES, slideStop, generate,
} from "../games/iceslide.js";
import type { IsDir, IsPuzzle } from "../games/iceslide.js";
import { loadRecord, saveRecord } from "../games/records.js";

export default function IceSlide() {
  const [diffIdx, setDiffIdx] = createSignal(1); // ふつう
  const diff = () => IS_DIFFICULTIES[diffIdx()];
  const [puzzle, setPuzzle] = createSignal<IsPuzzle | null>(null);
  const [pos, setPos] = createSignal(0);
  const [moves, setMoves] = createSignal(0);
  const [bests, setBests] = createSignal<Record<string, number>>(
    loadRecord<Record<string, number>>("iceslide", "best", {})
  );
  const cleared = () => puzzle() !== null && pos() === puzzle()!.goal && moves() > 0;
  const best = () => bests()[diff().id];
  let touchStart: [number, number] | null = null;

  function newGame(idx: number): void {
    setDiffIdx(idx);
    const d = IS_DIFFICULTIES[idx];
    const p = generate(d.size, d.density, d.minMoves);
    setPuzzle(p);
    setPos(p.start);
    setMoves(0);
  }
  newGame(1);

  function move(dir: IsDir): void {
    const p = puzzle();
    if (!p || cleared()) return;
    const next = slideStop(p.walls, diff().size, pos(), dir);
    if (next === pos()) return;
    setPos(next);
    const m = moves() + 1;
    setMoves(m);
    if (next === p.goal) {
      const id = diff().id;
      const prev = bests()[id];
      if (prev == null || m < prev) {
        const all = { ...bests(), [id]: m };
        setBests(all);
        saveRecord("iceslide", "best", all);
      }
    }
  }

  function onKey(e: KeyboardEvent): void {
    const map: Record<string, IsDir> = {
      ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right",
    };
    const dir = map[e.key];
    if (dir) {
      e.preventDefault();
      move(dir);
    }
  }
  window.addEventListener("keydown", onKey);
  onCleanup(() => window.removeEventListener("keydown", onKey));

  function onPointerDown(e: PointerEvent): void {
    touchStart = [e.clientX, e.clientY];
  }
  function onPointerUp(e: PointerEvent): void {
    if (!touchStart) return;
    const dx = e.clientX - touchStart[0];
    const dy = e.clientY - touchStart[1];
    touchStart = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
    move(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : (dy > 0 ? "down" : "up"));
  }

  return (
    <main class="page">
      <header class="game-head">
        <h1>氷のスライドパズル</h1>
        <p>方向を選ぶと壁まで滑る。ゴールのマスにぴたり止まればクリア</p>
      </header>

      <nav class="toolbar" aria-label="画面移動">
        <a class="btn btn--ghost" href={url("/")}>← ハブ</a>
      </nav>

      <div class="toolbar">
        <div class="seg" role="group" aria-label="難易度">
          <For each={IS_DIFFICULTIES}>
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
          新しい盤面
        </button>
      </div>

      <section class="stats" aria-label="記録">
        <div class="stat"><div class="label">手数</div><div class="value">{moves()}</div></div>
        <div class="stat"><div class="label">最短解</div><div class="value">{puzzle() ? puzzle()!.solution.length + " 手" : "―"}</div></div>
        <div class="stat"><div class="label">ベスト</div><div class="value">{best() == null ? "―" : best() + " 手"}</div></div>
      </section>

      <Show when={cleared()}>
        <div class="game-banner">
          <div>
            <div class="msg">クリア！ {moves()} 手でゴールに止まりました。</div>
            <div class="sub">記録はこのブラウザに保存されます。</div>
          </div>
          <div class="spacer" />
          <button class="btn btn--primary" type="button" onClick={() => newGame(diffIdx())}>
            次の盤面
          </button>
        </div>
      </Show>

      <div class="board-frame">
        <div
          class="is-board"
          style={{ "grid-template-columns": "repeat(" + diff().size + ", 1fr)" }}
          onPointerDown={onPointerDown}
          onPointerUp={onPointerUp}
        >
          <For each={puzzle()?.walls ?? []}>
            {(wall, i) => (
              <div
                class={[
                  "is-cell",
                  {
                    wall,
                    goal: puzzle()!.goal === i(),
                    start: puzzle()!.start === i(),
                  },
                ]}
                aria-hidden="true"
              >
                {puzzle()!.goal === i() ? <span class="is-goal-mark">★</span> : null}
                {pos() === i() ? <span class="is-player" /> : null}
              </div>
            )}
          </For>
        </div>
      </div>

      <div class="is-pad" role="group" aria-label="移動方向">
        <button type="button" class="btn is-dir" data-dir="up" onClick={() => move("up")} aria-label="上へ滑る">↑</button>
        <div class="is-pad-row">
          <button type="button" class="btn is-dir" data-dir="left" onClick={() => move("left")} aria-label="左へ滑る">←</button>
          <button type="button" class="btn is-dir" data-dir="down" onClick={() => move("down")} aria-label="下へ滑る">↓</button>
          <button type="button" class="btn is-dir" data-dir="right" onClick={() => move("right")} aria-label="右へ滑る">→</button>
        </div>
      </div>

      <details class="panel">
        <summary>遊び方 <span class="chev">▼</span></summary>
        <div class="body">
          <p>方向ボタン、キーボードの矢印キー、盤面のスワイプで滑ります。壁か盤の端にぶつかるまで止まれません。</p>
          <p>★のゴールは「通過」ではクリアにならず、ぴたりと止まったときだけクリアです。壁の配置を読み、止まる位置を逆算するのがコツです。</p>
          <p>盤面は必ず解けること（ゴールに止まれること）を検証して生成されています。</p>
        </div>
      </details>
    </main>
  );
}
