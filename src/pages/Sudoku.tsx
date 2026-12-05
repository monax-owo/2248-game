// 数独 ゲーム画面（ルート: /sudoku）
// ロジックは src/games/sudoku.ts（生成は一意解保証）。
import { createSignal, createMemo, createEffect, onCleanup, For, Show } from "solid-js";
import { url } from "../link.js";
import {
  SUDOKU_DIFFICULTIES, generatePuzzle, findConflicts, isComplete,
} from "../games/sudoku.js";
import type { Grid } from "../games/sudoku.js";
import { loadRecord, saveRecord } from "../games/records.js";

export default function Sudoku() {
  const [diffIdx, setDiffIdx] = createSignal(1); // ふつう
  const diff = () => SUDOKU_DIFFICULTIES[diffIdx()];
  const [givens, setGivens] = createSignal<boolean[]>([]);
  const [values, setValues] = createSignal<Grid>([]);
  const [notes, setNotes] = createSignal<number[][]>([]);
  const [selected, setSelected] = createSignal(40);
  const [notesMode, setNotesMode] = createSignal(false);
  const [seconds, setSeconds] = createSignal(0);
  const [done, setDone] = createSignal(false);
  const [generating, setGenerating] = createSignal(false);
  const [bests, setBests] = createSignal<Record<string, number>>(
    loadRecord<Record<string, number>>("sudoku", "best", {})
  );

  const conflicts = createMemo(() => findConflicts(values()));
  const best = () => bests()[diff().id];
  const selectedValue = () => values()[selected()] ?? 0;

  function newGame(idx: number): void {
    setDiffIdx(idx);
    setGenerating(true);
    // 生成は最大で数百ms かかることがあるため、表示を先に更新する
    setTimeout(() => {
      const p = generatePuzzle(SUDOKU_DIFFICULTIES[idx].holes);
      setGivens(p.givens);
      setValues(p.puzzle);
      setNotes(Array.from({ length: 81 }, () => []));
      setSelected(40);
      setSeconds(0);
      setDone(false);
      setGenerating(false);
    }, 30);
  }
  newGame(1);

  /* タイマー */
  createEffect(
    () => (!done() && !generating() && givens().length ? 1000 : null),
    (ms) => {
      if (ms == null) return;
      const id = setInterval(() => setSeconds((s) => s + 1), ms);
      return () => clearInterval(id);
    }
  );

  function finishIfComplete(next: Grid): void {
    if (!isComplete(next)) return;
    setDone(true);
    const id = diff().id;
    const prev = bests()[id];
    if (prev == null || seconds() < prev) {
      const all = { ...bests(), [id]: seconds() };
      setBests(all);
      saveRecord("sudoku", "best", all);
    }
  }

  function input(n: number): void {
    const i = selected();
    if (done() || givens()[i]) return;
    if (notesMode()) {
      const all = notes().map((a) => a.slice());
      const has = all[i].includes(n);
      all[i] = has ? all[i].filter((v) => v !== n) : [...all[i], n].sort();
      setNotes(all);
      return;
    }
    const next = values().slice();
    next[i] = next[i] === n ? 0 : n; // 同じ数字をもう一度押すと消える
    setValues(next);
    if (next[i] !== 0) {
      // 同じ行・列・ブロックのメモからその数字を取り除く
      const r = Math.floor(i / 9), c = i % 9;
      const all = notes().map((a, j) => {
        const jr = Math.floor(j / 9), jc = j % 9;
        const sameUnit = jr === r || jc === c ||
          (Math.floor(jr / 3) === Math.floor(r / 3) && Math.floor(jc / 3) === Math.floor(c / 3));
        return sameUnit ? a.filter((v) => v !== n) : a;
      });
      all[i] = [];
      setNotes(all);
    }
    finishIfComplete(next);
  }

  function erase(): void {
    const i = selected();
    if (done() || givens()[i]) return;
    const next = values().slice();
    next[i] = 0;
    setValues(next);
    const all = notes().map((a) => a.slice());
    all[i] = [];
    setNotes(all);
  }

  function onKey(e: KeyboardEvent): void {
    const k = e.key;
    if (k >= "1" && k <= "9") { input(Number(k)); return; }
    if (k === "Backspace" || k === "Delete") { erase(); return; }
    const i = selected();
    const r = Math.floor(i / 9), c = i % 9;
    if (k === "ArrowLeft" && c > 0) setSelected(i - 1);
    else if (k === "ArrowRight" && c < 8) setSelected(i + 1);
    else if (k === "ArrowUp" && r > 0) setSelected(i - 9);
    else if (k === "ArrowDown" && r < 8) setSelected(i + 9);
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
        <h1>数独</h1>
        <p>行・列・ブロックに1〜9を重複なく入れる</p>
      </header>

      <nav class="toolbar" aria-label="画面移動">
        <a class="btn btn--ghost" href={url("/")}>← ハブ</a>
      </nav>

      <div class="toolbar">
        <div class="seg" role="group" aria-label="難易度">
          <For each={SUDOKU_DIFFICULTIES}>
            {(d, i) => (
              <button
                type="button"
                data-diff={i()}
                aria-pressed={diffIdx() === i() ? "true" : "false"}
                onClick={() => { if (diffIdx() !== i()) newGame(i()); }}
              >
                {d.label + " 空き" + d.holes}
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
        <div class="stat"><div class="label">状態</div><div class="value">{generating() ? "生成中…" : done() ? "完成！" : "挑戦中"}</div></div>
      </section>

      <Show when={done()}>
        <div class="game-banner">
          <div>
            <div class="msg">クリア！ {mmss(seconds())} で完成しました。</div>
            <div class="sub">記録はこのブラウザに保存されます。</div>
          </div>
          <div class="spacer" />
          <button class="btn btn--primary" type="button" onClick={() => newGame(diffIdx())}>
            次の問題
          </button>
        </div>
      </Show>

      <div class="board-frame">
        <div class="sudoku-board">
          <For each={Array.from({ length: 81 }, (_, i) => i)}>
            {(i) => {
              const r = Math.floor(i / 9), c = i % 9;
              const v = () => values()[i] ?? 0;
              return (
                <button
                  type="button"
                  class={["sudoku-cell", {
                    given: givens()[i],
                    selected: selected() === i,
                    peer: selected() !== i &&
                      (Math.floor(selected() / 9) === r || selected() % 9 === c ||
                        (Math.floor(Math.floor(selected() / 9) / 3) === Math.floor(r / 3) &&
                          Math.floor((selected() % 9) / 3) === Math.floor(c / 3))),
                    same: v() !== 0 && v() === selectedValue(),
                    conflict: conflicts().has(i),
                    "thick-r": c % 3 === 2 && c !== 8,
                    "thick-b": r % 3 === 2 && r !== 8,
                  }]}
                  aria-label={"セル " + (r + 1) + "行" + (c + 1) + "列"}
                  onClick={() => setSelected(i)}
                >
                  <Show
                    when={v() !== 0}
                    fallback={
                      <span class="sudoku-notes">
                        <For each={[1, 2, 3, 4, 5, 6, 7, 8, 9]}>
                          {(n) => <span>{(notes()[i] ?? []).includes(n) ? n : ""}</span>}
                        </For>
                      </span>
                    }
                  >
                    {v()}
                  </Show>
                </button>
              );
            }}
          </For>
        </div>
      </div>

      <div class="sudoku-pad" aria-label="数字入力">
        <For each={[1, 2, 3, 4, 5, 6, 7, 8, 9]}>
          {(n) => (
            <button class="btn" type="button" onClick={() => input(n)}>{n}</button>
          )}
        </For>
        <button
          class="btn"
          type="button"
          aria-pressed={notesMode() ? "true" : "false"}
          onClick={() => setNotesMode((v) => !v)}
        >
          {notesMode() ? "✎ メモ ON" : "✎ メモ"}
        </button>
        <button class="btn" type="button" onClick={erase}>消す</button>
      </div>

      <details class="panel">
        <summary>遊び方 <span class="chev">▼</span></summary>
        <div class="body">
          <p>すべての行・列・3×3ブロックに1〜9が1つずつ入るように数字を置きます。最初から置かれている数字は変更できません。</p>
          <p>セルを選んで下の数字ボタン（またはキーボード）で入力します。重複した数字は赤く表示されます。メモモードでは候補数字を小さく書き込めます。</p>
          <p>問題は解が1つだけになるように生成されています。</p>
        </div>
      </details>
    </main>
  );
}
