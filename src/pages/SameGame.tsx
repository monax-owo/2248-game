// セイムゲーム ゲーム画面（ルート: /samegame）
// ロジックは src/games/samegame.ts。
import { createSignal, For, Show } from "solid-js";
import { url } from "../link.js";
import {
  SG_DIFFICULTIES, CLEAR_BONUS,
  generate, groupAt, removeGroup, hasMoves, remainingCount, isCleared,
} from "../games/samegame.js";
import type { SgCell } from "../games/samegame.js";
import { FI_SYMBOLS } from "../games/floodit.js";
import { loadRecord, saveRecord } from "../games/records.js";

export default function SameGame() {
  const [diffIdx, setDiffIdx] = createSignal(1); // ふつう
  const diff = () => SG_DIFFICULTIES[diffIdx()];
  const [board, setBoard] = createSignal<SgCell[]>([]);
  const [score, setScore] = createSignal(0);
  const [hover, setHover] = createSignal(-1);
  const [bests, setBests] = createSignal<Record<string, number>>(
    loadRecord<Record<string, number>>("samegame", "best", {})
  );
  const cleared = () => board().length > 0 && isCleared(board());
  const finished = () => board().length > 0 && (cleared() || !hasMoves(board(), diff().width, diff().height));
  const best = () => bests()[diff().id];
  const hoverGroup = () => (hover() >= 0 && !finished()
    ? groupAt(board(), diff().width, diff().height, hover())
    : new Set<number>());

  function newGame(idx: number): void {
    setDiffIdx(idx);
    const d = SG_DIFFICULTIES[idx];
    setBoard(generate(d.width, d.height, d.colors));
    setScore(0);
    setHover(-1);
  }
  newGame(1);

  function recordBest(total: number): void {
    const id = diff().id;
    const prev = bests()[id];
    if (prev == null || total > prev) {
      const all = { ...bests(), [id]: total };
      setBests(all);
      saveRecord("samegame", "best", all);
    }
  }

  function tap(i: number): void {
    if (finished()) return;
    const r = removeGroup(board(), diff().width, diff().height, i);
    if (r.removed < 2) return;
    let total = score() + r.points;
    if (isCleared(r.board)) total += CLEAR_BONUS;
    setBoard(r.board);
    setScore(total);
    setHover(-1);
    if (isCleared(r.board) || !hasMoves(r.board, diff().width, diff().height)) {
      recordBest(total);
    }
  }

  return (
    <main class="page">
      <header class="game-head">
        <h1>セイムゲーム</h1>
        <p>同色の塊を消して落下させ、全部消すか最後まで消し進める</p>
      </header>

      <nav class="toolbar" aria-label="画面移動">
        <a class="btn btn--ghost" href={url("/")}>← ハブ</a>
      </nav>

      <div class="toolbar">
        <div class="seg" role="group" aria-label="難易度">
          <For each={SG_DIFFICULTIES}>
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
        <div class="stat"><div class="label">スコア</div><div class="value">{score()}</div></div>
        <div class="stat"><div class="label">残り</div><div class="value">{remainingCount(board())} 個</div></div>
        <div class="stat"><div class="label">ベスト</div><div class="value">{best() == null ? "―" : best()}</div></div>
      </section>

      <Show when={finished()}>
        <div class="game-banner">
          <div>
            <div class="msg">
              {cleared()
                ? "全消しクリア！ スコア " + score() + "（ボーナス " + CLEAR_BONUS + " 含む）"
                : "消せる塊がなくなりました。残り " + remainingCount(board()) + " 個、スコア " + score() + " です。"}
            </div>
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
          class="sg-board"
          style={{ "grid-template-columns": "repeat(" + diff().width + ", 1fr)" }}
          onPointerLeave={() => setHover(-1)}
        >
          <For each={board()}>
            {(c, i) => (
              <button
                type="button"
                class={["sg-cell", { empty: c == null, hl: hoverGroup().has(i()) }]}
                data-color={c == null ? undefined : c + 1}
                aria-label={c == null ? "空き" : "色 " + (c + 1) + "（" + FI_SYMBOLS[c] + "）"}
                onPointerEnter={() => setHover(i())}
                onClick={() => tap(i())}
              >
                {c == null ? "" : FI_SYMBOLS[c]}
              </button>
            )}
          </For>
        </div>
      </div>

      <details class="panel">
        <summary>遊び方 <span class="chev">▼</span></summary>
        <div class="body">
          <p>上下左右につながった同色2個以上の塊をタップすると消えます。消えた分だけ上から落ち、列が空になると左に詰まります。</p>
          <p>得点は消した個数 n に対して n×(n-1) 点。大きな塊をまとめて消すほど高得点です。全部消すとボーナス {CLEAR_BONUS} 点が入ります。</p>
          <p>各色には記号も付いているので、色の違いが分かりにくい場合も記号で見分けられます。</p>
        </div>
      </details>
    </main>
  );
}
