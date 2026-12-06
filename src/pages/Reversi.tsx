// リバーシ ゲーム画面（ルート: /reversi）
// プレイヤーは黒、CPU が白。ロジックは src/games/reversi.ts。
import { createSignal, For, Show, onCleanup } from "solid-js";
import { url } from "../link.js";
import {
  EMPTY, BLACK, WHITE, RV_DIFFICULTIES, initialBoard, legalMoves, applyMove,
  countDiscs, isGameOver, chooseCpuMove,
} from "../games/reversi.js";
import type { Disc } from "../games/reversi.js";
import { loadRecord, saveRecord } from "../games/records.js";

interface RvStats { win: number; lose: number; draw: number }

export default function Reversi() {
  const [diffIdx, setDiffIdx] = createSignal(1);
  const diff = () => RV_DIFFICULTIES[diffIdx()];
  const [board, setBoard] = createSignal<Disc[]>(initialBoard());
  const [turn, setTurn] = createSignal<Disc>(BLACK);
  const [message, setMessage] = createSignal("");
  const [stats, setStats] = createSignal<Record<string, RvStats>>(
    loadRecord<Record<string, RvStats>>("reversi", "stats", {})
  );
  let timer: ReturnType<typeof setTimeout> | undefined;
  onCleanup(() => { if (timer) clearTimeout(timer); });

  const over = () => isGameOver(board());
  const counts = () => countDiscs(board());
  const myMoves = () => (turn() === BLACK && !over() ? legalMoves(board(), BLACK) : []);
  const myMoveIdx = () => new Set(myMoves().map((m) => m.idx));
  const result = () => {
    if (!over()) return null;
    const { black, white } = counts();
    return black > white ? "win" : black < white ? "lose" : "draw";
  };

  let recorded = false;
  function recordResult(finalBoard: Disc[]): void {
    if (recorded) return;
    if (!isGameOver(finalBoard)) return;
    const { black, white } = countDiscs(finalBoard);
    const r = black > white ? "win" : black < white ? "lose" : "draw";
    recorded = true;
    const id = diff().id;
    const cur = stats()[id] ?? { win: 0, lose: 0, draw: 0 };
    const next = { ...stats(), [id]: { ...cur, [r]: cur[r as keyof RvStats] + 1 } };
    setStats(next);
    saveRecord("reversi", "stats", next);
  }

  function scheduleCpu(b: Disc[]): void {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => cpuStep(b), 500);
  }

  function cpuStep(b: Disc[]): void {
    if (isGameOver(b)) return;
    const mv = chooseCpuMove(b, WHITE, diff().level);
    if (!mv) {
      // CPU パス
      setMessage("CPU はパスしました。続けて打てます。");
      setTurn(BLACK);
      if (legalMoves(b, BLACK).length === 0) finishCheck(b);
      return;
    }
    const next = applyMove(b, mv, WHITE);
    setBoard(next);
    if (isGameOver(next)) { setTurn(BLACK); finishCheck(next); return; }
    if (legalMoves(next, BLACK).length === 0) {
      setMessage("置ける場所がありません。パスします。");
      setTurn(WHITE);
      scheduleCpu(next);
      return;
    }
    setMessage("");
    setTurn(BLACK);
  }

  function finishCheck(b: Disc[]): void {
    if (isGameOver(b)) {
      setBoard(b);
      recordResult(b);
    }
  }

  function place(idx: number): void {
    if (turn() !== BLACK || over()) return;
    const mv = myMoves().find((m) => m.idx === idx);
    if (!mv) return;
    const next = applyMove(board(), mv, BLACK);
    setBoard(next);
    setMessage("");
    if (isGameOver(next)) { recordResult(next); return; }
    setTurn(WHITE);
    scheduleCpu(next);
  }

  function newGame(idx: number): void {
    if (timer) clearTimeout(timer);
    recorded = false;
    setDiffIdx(idx);
    setBoard(initialBoard());
    setTurn(BLACK);
    setMessage("");
  }

  const myStats = () => stats()[diff().id] ?? { win: 0, lose: 0, draw: 0 };

  return (
    <main class="page">
      <header class="game-head">
        <h1>リバーシ</h1>
        <p>黒があなた、白が CPU。挟んだ石をひっくり返して、最後に多い方の勝ち</p>
      </header>

      <nav class="toolbar" aria-label="画面移動">
        <a class="btn btn--ghost" href={url("/")}>← ハブ</a>
      </nav>

      <div class="toolbar">
        <div class="seg" role="group" aria-label="難易度（CPUの強さ）">
          <For each={RV_DIFFICULTIES}>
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
        <div class="stat"><div class="label">黒（あなた）</div><div class="value">{counts().black}</div></div>
        <div class="stat"><div class="label">白（CPU）</div><div class="value">{counts().white}</div></div>
        <div class="stat"><div class="label">戦績</div><div class="value">{myStats().win}勝 {myStats().lose}敗 {myStats().draw}分</div></div>
      </section>

      <Show when={message()}>
        <p class="rv-message" role="status">{message()}</p>
      </Show>

      <Show when={over()}>
        <div class="game-banner">
          <div>
            <div class="msg">
              {result() === "win" ? "勝ち！" : result() === "lose" ? "負け…" : "引き分け"}
              {" "}黒 {counts().black} ― 白 {counts().white}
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
        <div class={["rv-board", { thinking: turn() === WHITE && !over() }]}>
          <For each={board()}>
            {(cell, i) => (
              <button
                type="button"
                class={["rv-cell", { hint: myMoveIdx().has(i()) }]}
                disabled={cell !== EMPTY || !myMoveIdx().has(i())}
                aria-label={"マス " + (i() + 1) + (cell === BLACK ? " 黒" : cell === WHITE ? " 白" : myMoveIdx().has(i()) ? " 置ける" : "")}
                onClick={() => place(i())}
              >
                <Show when={cell !== EMPTY}>
                  <span class={["rv-disc", { black: cell === BLACK, white: cell === WHITE }]} />
                </Show>
              </button>
            )}
          </For>
        </div>
      </div>

      <details class="panel">
        <summary>遊び方 <span class="chev">▼</span></summary>
        <div class="body">
          <p>相手の石を自分の石で挟むように置くと、挟んだ石が全部ひっくり返ります。薄い点が付いたマスが、置ける場所です。</p>
          <p>置ける場所が無いときはパスになります。両者とも置けなくなったら終わりで、石の多い方の勝ちです。</p>
          <p>難易度は CPU の強さです。「つよい」は数手先まで読みます。</p>
        </div>
      </details>
    </main>
  );
}
