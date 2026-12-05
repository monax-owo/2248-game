// 15パズル ゲーム画面（ルート: /fifteen）
// ロジックは src/games/fifteen.ts。
import { createSignal, createEffect, For, Show } from "solid-js";
import { url } from "../link.js";
import {
  FIFTEEN_DIFFICULTIES, generate, moveTile, isSolved,
} from "../games/fifteen.js";
import { loadRecord, saveRecord } from "../games/records.js";

interface FifteenBest { seconds: number; moves: number; }

export default function Fifteen() {
  const [diffIdx, setDiffIdx] = createSignal(1); // ふつう 4×4
  const diff = () => FIFTEEN_DIFFICULTIES[diffIdx()];
  const size = () => diff().size;
  const [tiles, setTiles] = createSignal<number[]>([]);
  const [moves, setMoves] = createSignal(0);
  const [seconds, setSeconds] = createSignal(0);
  const [bests, setBests] = createSignal<Record<string, FifteenBest>>(
    loadRecord<Record<string, FifteenBest>>("fifteen", "best", {})
  );
  const done = () => tiles().length > 0 && isSolved(tiles()) && moves() > 0;
  const best = () => bests()[diff().id];

  function newGame(idx: number): void {
    setDiffIdx(idx);
    const d = FIFTEEN_DIFFICULTIES[idx];
    setTiles(generate(d.size, d.scrambles));
    setMoves(0);
    setSeconds(0);
  }
  newGame(1);

  createEffect(
    () => (!done() && tiles().length && moves() > 0 ? 1000 : null),
    (ms) => {
      if (ms == null) return;
      const id = setInterval(() => setSeconds((s) => s + 1), ms);
      return () => clearInterval(id);
    }
  );

  function slide(i: number): void {
    if (done()) return;
    const next = moveTile(tiles(), size(), i);
    if (!next) return;
    setTiles(next);
    const m = moves() + 1;
    setMoves(m);
    if (isSolved(next)) {
      const id = diff().id;
      const prev = bests()[id];
      if (!prev || seconds() < prev.seconds) {
        const all = { ...bests(), [id]: { seconds: seconds(), moves: m } };
        setBests(all);
        saveRecord("fifteen", "best", all);
      }
    }
  }

  const mmss = (s: number) =>
    Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");

  return (
    <main class="page">
      <header class="game-head">
        <h1>15パズル</h1>
        <p>タイルをスライドさせて、数字を順番に並べる</p>
      </header>

      <nav class="toolbar" aria-label="画面移動">
        <a class="btn btn--ghost" href={url("/")}>← ハブ</a>
      </nav>

      <div class="toolbar">
        <div class="seg" role="group" aria-label="難易度">
          <For each={FIFTEEN_DIFFICULTIES}>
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
          シャッフル
        </button>
      </div>

      <section class="stats" aria-label="記録">
        <div class="stat"><div class="label">手数</div><div class="value">{moves()}</div></div>
        <div class="stat"><div class="label">時間</div><div class="value">{mmss(seconds())}</div></div>
        <div class="stat"><div class="label">ベスト</div><div class="value">{best() ? mmss(best()!.seconds) + " / " + best()!.moves + "手" : "―"}</div></div>
      </section>

      <Show when={done()}>
        <div class="game-banner">
          <div>
            <div class="msg">クリア！ {moves()} 手・{mmss(seconds())} でそろいました。</div>
            <div class="sub">記録はこのブラウザに保存されます。</div>
          </div>
          <div class="spacer" />
          <button class="btn btn--primary" type="button" onClick={() => newGame(diffIdx())}>
            もう一度
          </button>
        </div>
      </Show>

      <div class="board-frame">
        <div
          class="fifteen-board"
          style={{ "grid-template-columns": "repeat(" + size() + ", 1fr)" }}
        >
          <For each={tiles()}>
            {(v, i) => (
              <button
                type="button"
                class={["fifteen-cell", { blank: v === 0, home: v !== 0 && v === i() + 1 }]}
                aria-label={v === 0 ? "空き" : "タイル " + v}
                onClick={() => slide(i())}
              >
                {v === 0 ? "" : v}
              </button>
            )}
          </For>
        </div>
      </div>

      <details class="panel">
        <summary>遊び方 <span class="chev">▼</span></summary>
        <div class="body">
          <p>空きマスの隣のタイルをタップするとスライドします。空きと同じ行・列のタイルは、間もまとめてずらせます。</p>
          <p>左上から右下へ 1, 2, 3, … と順番に並べ、最後のマスを空きにすればクリアです。完成状態からシャッフルしているため、必ず解けます。</p>
        </div>
      </details>
    </main>
  );
}
