// カックロ ゲーム画面（ルート: /kakuro）
// 黒マスのヒント（右=横の合計、下=縦の合計）に合うよう 1〜9 を入れる。
// ロジックは src/games/kakuro.ts（生成は一意解保証）。
import { createSignal, createMemo, createEffect, onCleanup, For, Show } from "solid-js";
import { url } from "../link.js";
import {
  KK_DIFFICULTIES, generateKakuro, kakuroConflicts, isKakuroSolved, kakuroEmptyCount,
} from "../games/kakuro.js";
import type { KakuroPuzzle } from "../games/kakuro.js";
import { loadRecord, saveRecord } from "../games/records.js";

export default function Kakuro() {
  const [diffIdx, setDiffIdx] = createSignal(1);
  const diff = () => KK_DIFFICULTIES[diffIdx()];
  const [puzzle, setPuzzle] = createSignal<KakuroPuzzle | null>(null);
  const [values, setValues] = createSignal<number[][]>([]);
  const [selected, setSelected] = createSignal<[number, number]>([1, 1]);
  const [seconds, setSeconds] = createSignal(0);
  const [done, setDone] = createSignal(false);
  const [generating, setGenerating] = createSignal(false);
  const [bests, setBests] = createSignal<Record<string, number>>(
    loadRecord<Record<string, number>>("kakuro", "best", {})
  );

  const conflicts = createMemo(() => {
    const p = puzzle();
    return p ? kakuroConflicts(p, values()) : new Set<string>();
  });
  const best = () => bests()[diff().id];

  function newGame(idx: number): void {
    setDiffIdx(idx);
    setGenerating(true);
    setTimeout(() => {
      const p = generateKakuro(KK_DIFFICULTIES[idx]);
      if (p) {
        setPuzzle(p);
        setValues(p.solution.map((row, r) => row.map((v, c) => (p.given[r][c] ? v : 0))));
        // 最初の白マスを選択
        outer: for (let r = 0; r < p.size; r++) {
          for (let c = 0; c < p.size; c++) {
            if (p.white[r][c]) { setSelected([r, c]); break outer; }
          }
        }
      }
      setSeconds(0);
      setDone(false);
      setGenerating(false);
    }, 30);
  }
  newGame(1);

  createEffect(
    () => (!done() && !generating() && puzzle() ? 1000 : null),
    (ms) => {
      if (ms == null) return;
      const id = setInterval(() => setSeconds((s) => s + 1), ms);
      return () => clearInterval(id);
    }
  );

  function input(n: number): void {
    const p = puzzle();
    if (!p || done()) return;
    const [r, c] = selected();
    if (!p.white[r][c] || p.given[r][c]) return;
    const next = values().map((row) => row.slice());
    next[r][c] = next[r][c] === n ? 0 : n;
    setValues(next);
    if (isKakuroSolved(p, next)) {
      setDone(true);
      const id = diff().id;
      const prev = bests()[id];
      if (prev == null || seconds() < prev) {
        const all = { ...bests(), [id]: seconds() };
        setBests(all);
        saveRecord("kakuro", "best", all);
      }
    }
  }

  function erase(): void {
    const p = puzzle();
    if (!p || done()) return;
    const [r, c] = selected();
    if (!p.white[r][c] || p.given[r][c]) return;
    const next = values().map((row) => row.slice());
    next[r][c] = 0;
    setValues(next);
  }

  function moveSelection(dr: number, dc: number): void {
    const p = puzzle();
    if (!p) return;
    let [r, c] = selected();
    for (let step = 0; step < p.size; step++) {
      r += dr; c += dc;
      if (r < 0 || c < 0 || r >= p.size || c >= p.size) return;
      if (p.white[r][c]) { setSelected([r, c]); return; }
    }
  }

  function onKey(e: KeyboardEvent): void {
    const k = e.key;
    if (k >= "1" && k <= "9") { input(Number(k)); return; }
    if (k === "Backspace" || k === "Delete") { erase(); return; }
    if (k === "ArrowLeft") moveSelection(0, -1);
    else if (k === "ArrowRight") moveSelection(0, 1);
    else if (k === "ArrowUp") moveSelection(-1, 0);
    else if (k === "ArrowDown") moveSelection(1, 0);
    else return;
    e.preventDefault();
  }
  window.addEventListener("keydown", onKey);
  onCleanup(() => window.removeEventListener("keydown", onKey));

  const mmss = (s: number) =>
    Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");

  return (
    <main class="page">
      <header class="game-head">
        <h1>カックロ</h1>
        <p>ヒントの合計に合うよう、同じ区間に同じ数字を入れずに 1〜9 を入れる</p>
      </header>

      <nav class="toolbar" aria-label="画面移動">
        <a class="btn btn--ghost" href={url("/")}>← ハブ</a>
      </nav>

      <div class="toolbar">
        <div class="seg" role="group" aria-label="難易度">
          <For each={KK_DIFFICULTIES}>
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
          新しい問題
        </button>
      </div>

      <section class="stats" aria-label="記録">
        <div class="stat"><div class="label">時間</div><div class="value">{mmss(seconds())}</div></div>
        <div class="stat"><div class="label">ベスト</div><div class="value">{best() == null ? "―" : mmss(best()!)}</div></div>
        <div class="stat"><div class="label">残り</div><div class="value">{puzzle() ? kakuroEmptyCount(puzzle()!, values()) : "―"}</div></div>
      </section>

      <Show when={done()}>
        <div class="game-banner">
          <div>
            <div class="msg">クリア！ {mmss(seconds())} で完成しました</div>
            <div class="sub">記録はこのブラウザに保存されます。</div>
          </div>
          <div class="spacer" />
          <button class="btn btn--primary" type="button" onClick={() => newGame(diffIdx())}>
            次の問題
          </button>
        </div>
      </Show>

      <div class="board-frame kk-frame">
        <Show when={puzzle()} keyed fallback={<p class="kk-loading">生成中…</p>}>
          <div
            class="kk-board"
            style={{ "grid-template-columns": `repeat(${puzzle()!.size}, 1fr)` }}
          >
            <For each={Array.from({ length: puzzle()!.size }, (_, r) => r)}>
              {(r) => (
                <For each={Array.from({ length: puzzle()!.size }, (_, c) => c)}>
                  {(c) => {
                    const p = puzzle()!;
                    const isWhite = p.white[r][c];
                    const v = () => values()[r]?.[c] ?? 0;
                    return (
                      <Show
                        when={isWhite}
                        fallback={
                          <span class="kk-black">
                            <Show when={p.acrossClue[r][c] > 0}>
                              <span class="kk-clue across">{p.acrossClue[r][c]}</span>
                            </Show>
                            <Show when={p.downClue[r][c] > 0}>
                              <span class="kk-clue down">{p.downClue[r][c]}</span>
                            </Show>
                          </span>
                        }
                      >
                        <button
                          type="button"
                          class={[
                            "kk-cell",
                            {
                              given: p.given[r][c],
                              selected: selected()[0] === r && selected()[1] === c,
                              conflict: conflicts().has(r + "," + c),
                            },
                          ]}
                          aria-label={"セル " + (r + 1) + "行" + (c + 1) + "列"}
                          onClick={() => setSelected([r, c])}
                        >
                          {v() !== 0 ? v() : ""}
                        </button>
                      </Show>
                    );
                  }}
                </For>
              )}
            </For>
          </div>
        </Show>
      </div>

      <div class="sudoku-pad" aria-label="数字入力">
        <For each={[1, 2, 3, 4, 5, 6, 7, 8, 9]}>
          {(n) => (
            <button class="btn" type="button" onClick={() => input(n)}>{n}</button>
          )}
        </For>
        <button class="btn" type="button" onClick={erase}>消す</button>
      </div>

      <details class="panel">
        <summary>遊び方 <span class="chev">▼</span></summary>
        <div class="body">
          <p>黒マスの右上の数字は、その右に続く白マス（横の区間）の合計、下の数字はその下に続く白マス（縦の区間）の合計です。</p>
          <p>各区間の中では同じ数字を2回使えません。マスを選んで下の数字ボタン（またはキーボード）で入力します。重複や合計オーバーのマスは赤く表示されます。最初から入っている数字は変更できません。</p>
          <p>問題は解が1つだけになるように生成されています。難易度は盤面の大きさで変わります。</p>
        </div>
      </details>
    </main>
  );
}
