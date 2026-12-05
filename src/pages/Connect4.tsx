// 四目並べ ゲーム画面（ルート: /connect4）
// プレイヤーが先手、CPU が後手。ロジックは src/games/connect4.ts。
import { createSignal, For, Show, onCleanup } from "solid-js";
import { url } from "../link.js";
import {
  C4_EMPTY, C4_PLAYER, C4_CPU, C4_COLS, C4_DIFFICULTIES, emptyBoard,
  dropPiece, findWinner, isFull, chooseCpuColumn,
} from "../games/connect4.js";
import type { C4Cell } from "../games/connect4.js";
import { loadRecord, saveRecord } from "../games/records.js";

interface C4Stats { win: number; lose: number; draw: number }

export default function Connect4() {
  const [diffIdx, setDiffIdx] = createSignal(1);
  const diff = () => C4_DIFFICULTIES[diffIdx()];
  const [board, setBoard] = createSignal<C4Cell[]>(emptyBoard());
  const [busy, setBusy] = createSignal(false);
  const [lastCol, setLastCol] = createSignal(-1);
  const [stats, setStats] = createSignal<Record<string, C4Stats>>(
    loadRecord<Record<string, C4Stats>>("connect4", "stats", {})
  );
  let timer: ReturnType<typeof setTimeout> | undefined;
  onCleanup(() => { if (timer) clearTimeout(timer); });

  const winner = () => findWinner(board());
  const draw = () => !winner() && isFull(board());
  const finished = () => !!winner() || draw();
  const winLine = () => new Set(winner()?.line ?? []);

  function record(key: keyof C4Stats): void {
    const id = diff().id;
    const cur = stats()[id] ?? { win: 0, lose: 0, draw: 0 };
    const next = { ...stats(), [id]: { ...cur, [key]: cur[key] + 1 } };
    setStats(next);
    saveRecord("connect4", "stats", next);
  }

  function play(col: number): void {
    if (busy() || finished()) return;
    const dropped = dropPiece(board(), col, C4_PLAYER);
    if (!dropped) return;
    setBoard(dropped.board);
    setLastCol(col);
    if (findWinner(dropped.board)) { record("win"); return; }
    if (isFull(dropped.board)) { record("draw"); return; }
    setBusy(true);
    timer = setTimeout(() => {
      const colCpu = chooseCpuColumn(dropped.board, C4_CPU, diff());
      setBusy(false);
      if (colCpu == null) return;
      const d2 = dropPiece(dropped.board, colCpu, C4_CPU);
      if (!d2) return;
      setBoard(d2.board);
      setLastCol(colCpu);
      if (findWinner(d2.board)) record("lose");
      else if (isFull(d2.board)) record("draw");
    }, 450);
  }

  function newGame(idx: number): void {
    if (timer) clearTimeout(timer);
    setDiffIdx(idx);
    setBoard(emptyBoard());
    setBusy(false);
    setLastCol(-1);
  }

  const myStats = () => stats()[diff().id] ?? { win: 0, lose: 0, draw: 0 };
  /* 表示は最上段から: row 5 → 0 */
  const displayCells = () => {
    const b = board();
    const cells: { cell: C4Cell; idx: number }[] = [];
    for (let row = 5; row >= 0; row--) {
      for (let col = 0; col < C4_COLS; col++) cells.push({ cell: b[row * C4_COLS + col], idx: row * C4_COLS + col });
    }
    return cells;
  };

  return (
    <main class="page">
      <header class="game-head">
        <h1>四目並べ</h1>
        <p>列を選んで石を落とす。縦・横・斜めのどれか4つ並べれば勝ち（CPU対戦）</p>
      </header>

      <nav class="toolbar" aria-label="画面移動">
        <a class="btn btn--ghost" href={url("/")}>← ハブ</a>
      </nav>

      <div class="toolbar">
        <div class="seg" role="group" aria-label="難易度（CPUの強さ）">
          <For each={C4_DIFFICULTIES}>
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
          最初から
        </button>
      </div>

      <section class="stats" aria-label="記録">
        <div class="stat"><div class="label">戦績</div><div class="value">{myStats().win}勝 {myStats().lose}敗 {myStats().draw}分</div></div>
        <div class="stat"><div class="label">手番</div><div class="value">{finished() ? "終了" : busy() ? "CPU" : "あなた"}</div></div>
      </section>

      <Show when={finished()}>
        <div class="game-banner">
          <div>
            <div class="msg">
              {winner()?.player === C4_PLAYER ? "勝ち！" : winner() ? "負け…" : "引き分け"}
            </div>
            <div class="sub">記録はこのブラウザに保存されます。</div>
          </div>
          <div class="spacer" />
          <button class="btn btn--primary" type="button" onClick={() => newGame(diffIdx())}>
            もう一局
          </button>
        </div>
      </Show>

      <div class="board-frame">
        <div class="c4-cols" role="group" aria-label="列の選択">
          <For each={[0, 1, 2, 3, 4, 5, 6]}>
            {(col) => (
              <button
                type="button"
                class="c4-colbtn"
                data-col={col}
                disabled={busy() || finished()}
                aria-label={"列 " + (col + 1) + " に落とす"}
                onClick={() => play(col)}
              >
                ▼
              </button>
            )}
          </For>
        </div>
        <div class="c4-board">
          <For each={displayCells()}>
            {(item) => (
              <div
                class={["c4-cell", {
                  win: winLine().has(item.idx),
                  last: lastCol() >= 0 && item.idx % C4_COLS === lastCol(),
                }]}
              >
                <Show when={item.cell !== C4_EMPTY}>
                  <span class={["c4-disc", { player: item.cell === C4_PLAYER, cpu: item.cell === C4_CPU }]} />
                </Show>
              </div>
            )}
          </For>
        </div>
      </div>

      <details class="panel">
        <summary>遊び方 <span class="chev">▼</span></summary>
        <div class="body">
          <p>上の ▼ ボタンで列を選ぶと、その列の一番下の空きに石が落ちます。自分の石を縦・横・斜めのどれかで4つ並べれば勝ちです。</p>
          <p>難易度は CPU の読みの深さです。「つよい」は7手先まで読みます。</p>
        </div>
      </details>
    </main>
  );
}
