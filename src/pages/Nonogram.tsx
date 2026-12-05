// ノノグラム ゲーム画面（ルート: /nonogram）
// ロジックは src/games/nonogram.ts。
import { createSignal, createMemo, createEffect, onCleanup, For, Show } from "solid-js";
import { url } from "../link.js";
import {
  NG_DIFFICULTIES, generatePattern, computeHints, checkWin,
} from "../games/nonogram.js";
import { loadRecord, saveRecord } from "../games/records.js";

type Mode = "fill" | "cross";

/* ズーム（1マスの px サイズ）。難易度ごとの初期値と変更範囲 */
const NG_CELL_DEFAULTS = [44, 28, 24];
const NG_CELL_MIN = 16;
const NG_CELL_MAX = 60;
const NG_CELL_STEP = 4;

export default function Nonogram() {
  const [diffIdx, setDiffIdx] = createSignal(1); // ふつう 10×10
  const diff = () => NG_DIFFICULTIES[diffIdx()];
  const size = () => diff().size;
  const [pattern, setPattern] = createSignal<boolean[]>([]);
  const [filled, setFilled] = createSignal<boolean[]>([]);
  const [crossed, setCrossed] = createSignal<boolean[]>([]);
  const [mode, setMode] = createSignal<Mode>("fill");
  const [cellPx, setCellPx] = createSignal(NG_CELL_DEFAULTS[1]);
  const [seconds, setSeconds] = createSignal(0);
  const [done, setDone] = createSignal(false);
  const [bests, setBests] = createSignal<Record<string, number>>(
    loadRecord<Record<string, number>>("nonogram", "best", {})
  );

  const hints = createMemo(() => computeHints(pattern(), size()));
  const maxRowHints = createMemo(() => Math.max(...hints().rows.map((h) => h.length)));
  const maxColHints = createMemo(() => Math.max(...hints().cols.map((h) => h.length)));
  const filledCount = createMemo(() => filled().filter(Boolean).length);
  const answerCount = createMemo(() => pattern().filter(Boolean).length);
  const best = () => bests()[diff().id];

  function newGame(idx: number): void {
    setDiffIdx(idx);
    setCellPx(NG_CELL_DEFAULTS[idx]);
    const d = NG_DIFFICULTIES[idx];
    const n = d.size * d.size;
    setPattern(generatePattern(d.size));
    setFilled(new Array<boolean>(n).fill(false));
    setCrossed(new Array<boolean>(n).fill(false));
    setSeconds(0);
    setDone(false);
  }
  newGame(1);

  /* タイマー */
  createEffect(
    () => (!done() && pattern().length ? 1000 : null),
    (ms) => {
      if (ms == null) return;
      const id = setInterval(() => setSeconds((s) => s + 1), ms);
      return () => clearInterval(id);
    }
  );

  function apply(i: number, paintValue: boolean | null): void {
    if (done()) return;
    if (mode() === "fill") {
      const next = filled().slice();
      next[i] = paintValue ?? !next[i];
      setFilled(next);
      if (next[i]) {
        const cx = crossed().slice();
        cx[i] = false;
        setCrossed(cx);
      }
      if (checkWin(pattern(), next)) {
        setDone(true);
        const id = diff().id;
        const prev = bests()[id];
        if (prev == null || seconds() < prev) {
          const all = { ...bests(), [id]: seconds() };
          setBests(all);
          saveRecord("nonogram", "best", all);
        }
      }
    } else {
      const next = crossed().slice();
      next[i] = paintValue ?? !next[i];
      setCrossed(next);
      if (next[i]) {
        const f = filled().slice();
        f[i] = false;
        setFilled(f);
      }
    }
  }

  /* ドラッグ塗り: 押し始めたセルの状態を他のセルにも適用する */
  let painting: boolean | null = null;
  let paintValue = false;
  function onPointerDown(i: number, e: PointerEvent): void {
    e.preventDefault();
    painting = true;
    paintValue = mode() === "fill" ? !filled()[i] : !crossed()[i];
    apply(i, paintValue);
  }
  function onPointerEnter(i: number): void {
    if (painting) apply(i, paintValue);
  }
  function endPaint(): void { painting = null; }
  window.addEventListener("pointerup", endPaint);
  window.addEventListener("pointercancel", endPaint);
  onCleanup(() => {
    window.removeEventListener("pointerup", endPaint);
    window.removeEventListener("pointercancel", endPaint);
  });

  const mmss = (s: number) =>
    Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");

  /* ヒント付き一体グリッドのセル列を作る */
  function gridCells() {
    const sz = size();
    const mr = maxRowHints(), mc = maxColHints();
    const h = hints();
    const cells: { kind: "corner" | "colhint" | "rowhint" | "cell"; idx?: number; text?: string; done?: boolean }[] = [];
    // 上部: 角 + 列ヒント
    for (let hr = 0; hr < mc; hr++) {
      for (let k = 0; k < mr; k++) cells.push({ kind: "corner" });
      for (let c = 0; c < sz; c++) {
        const ch = h.cols[c];
        const pos = hr - (mc - ch.length);
        // その列のヒントがそろったか（塗り数が一致）
        const colFilled = pattern().length
          ? Array.from({ length: sz }, (_, r) => r * sz + c).filter((i) => filled()[i]).length
          : 0;
        const colAnswer = ch.reduce((a, b) => a + b, 0);
        cells.push({
          kind: "colhint",
          text: pos >= 0 ? String(ch[pos]) : "",
          done: colFilled === colAnswer,
        });
      }
    }
    // 本体: 行ヒント + セル
    for (let r = 0; r < sz; r++) {
      const rh = h.rows[r];
      const rowFilled = Array.from({ length: sz }, (_, c) => r * sz + c)
        .filter((i) => filled()[i]).length;
      const rowAnswer = rh.reduce((a, b) => a + b, 0);
      for (let k = 0; k < mr; k++) {
        const pos = k - (mr - rh.length);
        cells.push({
          kind: "rowhint",
          text: pos >= 0 ? String(rh[pos]) : "",
          done: rowFilled === rowAnswer,
        });
      }
      for (let c = 0; c < sz; c++) cells.push({ kind: "cell", idx: r * sz + c });
    }
    return cells;
  }

  return (
    <main class="page wide">
      <header class="game-head">
        <h1>ノノグラム</h1>
        <p>数字をヒントにマスを塗って、絵を浮かび上がらせる</p>
      </header>

      <nav class="toolbar" aria-label="画面移動">
        <a class="btn btn--ghost" href={url("/")}>← ハブ</a>
      </nav>

      <div class="toolbar">
        <div class="seg" role="group" aria-label="難易度">
          <For each={NG_DIFFICULTIES}>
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
        <div class="stat"><div class="label">塗ったマス</div><div class="value">{filledCount()} / {answerCount()}</div></div>
        <div class="stat"><div class="label">時間</div><div class="value">{mmss(seconds())}</div></div>
        <div class="stat"><div class="label">ベスト</div><div class="value">{best() == null ? "―" : mmss(best()!)}</div></div>
      </section>

      <div class="toolbar">
        <button
          class="btn"
          type="button"
          aria-pressed={mode() === "fill" ? "true" : "false"}
          onClick={() => setMode("fill")}
        >
          ■ 塗る
        </button>
        <button
          class="btn"
          type="button"
          aria-pressed={mode() === "cross" ? "true" : "false"}
          onClick={() => setMode("cross")}
        >
          × バツ
        </button>
        <button
          class="btn"
          type="button"
          aria-label="盤面を縮小"
          disabled={cellPx() <= NG_CELL_MIN}
          onClick={() => setCellPx((v) => Math.max(NG_CELL_MIN, v - NG_CELL_STEP))}
        >
          － 縮小
        </button>
        <button
          class="btn"
          type="button"
          aria-label="盤面を拡大"
          disabled={cellPx() >= NG_CELL_MAX}
          onClick={() => setCellPx((v) => Math.min(NG_CELL_MAX, v + NG_CELL_STEP))}
        >
          ＋ 拡大
        </button>
      </div>

      <Show when={done()}>
        <div class="game-banner">
          <div>
            <div class="msg">クリア！ {mmss(seconds())} で模様が完成しました。</div>
            <div class="sub">記録はこのブラウザに保存されます。</div>
          </div>
          <div class="spacer" />
          <button class="btn btn--primary" type="button" onClick={() => newGame(diffIdx())}>
            次の問題
          </button>
        </div>
      </Show>

      <div class="board-frame">
        <div class="nonogram-scroll">
        <div
          class="nonogram-grid"
          style={{
            "--ng-cell": cellPx() + "px",
            "grid-template-columns":
              "repeat(" + maxRowHints() + ", var(--ng-hint-w)) repeat(" + size() + ", var(--ng-cell))",
          }}
        >
          <For each={gridCells()}>
            {(cell) => {
              if (cell.kind === "cell") {
                const i = cell.idx!;
                return (
                  <div
                    class={["ng-cell", {
                      filled: filled()[i],
                      crossed: crossed()[i] && !filled()[i],
                      "thick-r": (i % size()) % 5 === 4 && (i % size()) !== size() - 1,
                      "thick-b": Math.floor(i / size()) % 5 === 4 && Math.floor(i / size()) !== size() - 1,
                    }]}
                    role="button"
                    aria-label={"マス " + (i + 1)}
                    onPointerDown={(e) => onPointerDown(i, e)}
                    onPointerEnter={() => onPointerEnter(i)}
                  >
                    {crossed()[i] && !filled()[i] ? "×" : ""}
                  </div>
                );
              }
              if (cell.kind === "corner") return <div class="ng-corner" />;
              return (
                <div class={cell.kind === "colhint" ? "ng-colhint" : "ng-rowhint"}>
                  <span class={cell.done ? "hint-done" : ""}>{cell.text}</span>
                </div>
              );
            }}
          </For>
        </div>
        </div>
      </div>

      <details class="panel">
        <summary>遊び方 <span class="chev">▼</span></summary>
        <div class="body">
          <p>行・列の数字は、その列で連続して塗るマスの長さを表します。数字が複数あるときは、その順番に、間に1マス以上の空きを挟んで塗ります。</p>
          <p>塗らないと分かったマスには×モードで印を付けられます。ドラッグで連続して塗ることもできます。正解の模様と完全に一致すればクリアです。</p>
        </div>
      </details>
    </main>
  );
}
