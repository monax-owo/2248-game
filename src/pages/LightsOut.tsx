// ライツアウト ゲーム画面（ルート: /lightsout）
// ロジックは src/games/lightsout.ts。
import { createSignal, For, Show } from "solid-js";
import { url } from "../link.js";
import { LO_DIFFICULTIES, generate, toggleCell, isSolved, litCount } from "../games/lightsout.js";
import { loadRecord, saveRecord } from "../games/records.js";

export default function LightsOut() {
  const [diffIdx, setDiffIdx] = createSignal(1); // ふつう 4×4
  const diff = () => LO_DIFFICULTIES[diffIdx()];
  const [cells, setCells] = createSignal<boolean[]>([]);
  const [moves, setMoves] = createSignal(0);
  const [bests, setBests] = createSignal<Record<string, number>>(
    loadRecord<Record<string, number>>("lightsout", "best", {})
  );
  const solved = () => isSolved(cells()) && moves() > 0;
  const best = () => bests()[diff().id];

  function newGame(idx: number): void {
    setDiffIdx(idx);
    const d = LO_DIFFICULTIES[idx];
    setCells(generate(d.size, d.presses).state);
    setMoves(0);
  }
  newGame(1);

  function press(i: number): void {
    if (solved()) return;
    const next = toggleCell(cells(), diff().size, i);
    setCells(next);
    const m = moves() + 1;
    setMoves(m);
    if (isSolved(next)) {
      const id = diff().id;
      const prev = bests()[id];
      if (prev == null || m < prev) {
        const all = { ...bests(), [id]: m };
        setBests(all);
        saveRecord("lightsout", "best", all);
      }
    }
  }

  return (
    <main class="page">
      <header class="game-head">
        <h1>ライツアウト</h1>
        <p>押すと周囲も反転するライトを、すべて消す</p>
      </header>

      <nav class="toolbar" aria-label="画面移動">
        <a class="btn btn--ghost" href={url("/")}>← ハブ</a>
      </nav>

      <div class="toolbar">
        <div class="seg" role="group" aria-label="難易度">
          <For each={LO_DIFFICULTIES}>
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
          新しいパズル
        </button>
      </div>

      <section class="stats" aria-label="記録">
        <div class="stat"><div class="label">手数</div><div class="value">{moves()}</div></div>
        <div class="stat"><div class="label">点灯中</div><div class="value">{litCount(cells())} / {diff().size * diff().size}</div></div>
        <div class="stat"><div class="label">ベスト</div><div class="value">{best() == null ? "―" : best() + " 手"}</div></div>
      </section>

      <Show when={solved()}>
        <div class="game-banner">
          <div>
            <div class="msg">クリア！ {moves()} 手で全消灯しました。</div>
            <div class="sub">記録はこのブラウザに保存されます。</div>
          </div>
          <div class="spacer" />
          <button class="btn btn--primary" type="button" onClick={() => newGame(diffIdx())}>
            次のパズル
          </button>
        </div>
      </Show>

      <div class="board-frame">
        <div
          class="lo-board"
          style={{ "grid-template-columns": "repeat(" + diff().size + ", 1fr)" }}
        >
          <For each={cells()}>
            {(on, i) => (
              <button
                type="button"
                class={["lo-cell", { on }]}
                aria-label={"ライト " + (i() + 1)}
                aria-pressed={on ? "true" : "false"}
                onClick={() => press(i())}
              />
            )}
          </For>
        </div>
      </div>

      <details class="panel">
        <summary>遊び方 <span class="chev">▼</span></summary>
        <div class="body">
          <p>ライトを押すと、そのライトと上下左右のライトが点灯／消灯反転します。すべてのライトを消せばクリアです。</p>
          <p>パズルは「全消灯からランダムに押す」方法で作られているため、必ず解けます。</p>
        </div>
      </details>
    </main>
  );
}
