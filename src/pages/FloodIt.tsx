// フラッドイット ゲーム画面（ルート: /floodit）
// ロジックは src/games/floodit.ts。
import { createSignal, For, Show } from "solid-js";
import { url } from "../link.js";
import {
  FI_DIFFICULTIES, FI_SYMBOLS,
  generate, applyColor, isComplete, floodRegion,
} from "../games/floodit.js";
import { loadRecord, saveRecord } from "../games/records.js";

export default function FloodIt() {
  const [diffIdx, setDiffIdx] = createSignal(1); // ふつう
  const diff = () => FI_DIFFICULTIES[diffIdx()];
  const [board, setBoard] = createSignal<number[]>([]);
  const [moves, setMoves] = createSignal(0);
  const [bests, setBests] = createSignal<Record<string, number>>(
    loadRecord<Record<string, number>>("floodit", "best", {})
  );
  const cleared = () => board().length > 0 && isComplete(board());
  const over = () => !cleared() && moves() >= diff().maxMoves;
  const regionSize = () => floodRegion(board(), diff().size).size;
  const best = () => bests()[diff().id];

  function newGame(idx: number): void {
    setDiffIdx(idx);
    const d = FI_DIFFICULTIES[idx];
    setBoard(generate(d.size, d.colors));
    setMoves(0);
  }
  newGame(1);

  function choose(color: number): void {
    if (cleared() || over()) return;
    if (board()[0] === color) return; // 同じ色は手数に数えない
    const next = applyColor(board(), diff().size, color);
    setBoard(next);
    const m = moves() + 1;
    setMoves(m);
    if (isComplete(next)) {
      const id = diff().id;
      const prev = bests()[id];
      if (prev == null || m < prev) {
        const all = { ...bests(), [id]: m };
        setBests(all);
        saveRecord("floodit", "best", all);
      }
    }
  }

  return (
    <main class="page">
      <header class="game-head">
        <h1>フラッドイット</h1>
        <p>左上の領域の色を変えて広げ、制限手数内に全面をそろえる</p>
      </header>

      <nav class="toolbar" aria-label="画面移動">
        <a class="btn btn--ghost" href={url("/")}>← ハブ</a>
      </nav>

      <div class="toolbar">
        <div class="seg" role="group" aria-label="難易度">
          <For each={FI_DIFFICULTIES}>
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
        <div class="stat"><div class="label">手数</div><div class="value">{moves()} / {diff().maxMoves}</div></div>
        <div class="stat"><div class="label">そろえた範囲</div><div class="value">{regionSize()} / {diff().size * diff().size}</div></div>
        <div class="stat"><div class="label">ベスト</div><div class="value">{best() == null ? "―" : best() + " 手"}</div></div>
      </section>

      <Show when={cleared()}>
        <div class="game-banner">
          <div>
            <div class="msg">クリア！ {moves()} 手で全面そろいました。</div>
            <div class="sub">記録はこのブラウザに保存されます。</div>
          </div>
          <div class="spacer" />
          <button class="btn btn--primary" type="button" onClick={() => newGame(diffIdx())}>
            次の盤面
          </button>
        </div>
      </Show>
      <Show when={over()}>
        <div class="game-banner">
          <div>
            <div class="msg">手数切れです。あと {diff().size * diff().size - regionSize()} マス残りました。</div>
            <div class="sub">色の順番を変えると少ない手数で広がります。</div>
          </div>
          <div class="spacer" />
          <button class="btn btn--primary" type="button" onClick={() => newGame(diffIdx())}>
            もう一度
          </button>
        </div>
      </Show>

      <div class="board-frame">
        <div
          class="fi-board"
          style={{ "grid-template-columns": "repeat(" + diff().size + ", 1fr)" }}
          role="img"
          aria-label="フラッドイットの盤面"
        >
          <For each={board()}>
            {(c) => (
              <div class="fi-cell" data-color={c + 1} aria-hidden="true">
                <span>{FI_SYMBOLS[c]}</span>
              </div>
            )}
          </For>
        </div>
      </div>

      <div class="fi-palette" role="group" aria-label="色を選ぶ">
        <For each={Array.from({ length: diff().colors }, (_, i) => i)}>
          {(c) => (
            <button
              type="button"
              class="fi-color"
              data-color={c + 1}
              data-active={board()[0] === c ? "true" : undefined}
              aria-label={"色 " + (c + 1) + "（" + FI_SYMBOLS[c] + "）を選ぶ"}
              onClick={() => choose(c)}
            >
              {FI_SYMBOLS[c]}
            </button>
          )}
        </For>
      </div>

      <details class="panel">
        <summary>遊び方 <span class="chev">▼</span></summary>
        <div class="body">
          <p>下のボタンで色を選ぶと、左上とつながっている領域がその色に変わり、隣り合う同じ色のマスを取り込んで広がります。</p>
          <p>制限手数内に盤面全体を1色にそろえればクリアです。各色には記号も付いているので、色の違いが分かりにくい場合も記号で見分けられます。</p>
        </div>
      </details>
    </main>
  );
}
