// マインスイーパ ゲーム画面（ルート: /minesweeper）
// ロジックは src/games/minesweeper.ts。地雷は初手クリック後に安全配置する。
import { createSignal, createMemo, createEffect, For, Show } from "solid-js";
import { url } from "../link.js";
import {
  MS_DIFFICULTIES, generateMines, computeNumbers, revealCells, isWin,
} from "../games/minesweeper.js";
import { loadRecord, saveRecord } from "../games/records.js";

type Status = "playing" | "won" | "lost";

export default function Minesweeper() {
  const [diffIdx, setDiffIdx] = createSignal(0);
  const diff = () => MS_DIFFICULTIES[diffIdx()];
  const total = () => diff().cols * diff().rows;

  const [mines, setMines] = createSignal<boolean[] | null>(null);
  const [numbers, setNumbers] = createSignal<number[]>([]);
  const [revealed, setRevealed] = createSignal<boolean[]>([]);
  const [flagged, setFlagged] = createSignal<boolean[]>([]);
  const [status, setStatus] = createSignal<Status>("playing");
  const [seconds, setSeconds] = createSignal(0);
  const [flagMode, setFlagMode] = createSignal(false);
  const [bests, setBests] = createSignal<Record<string, number>>(
    loadRecord<Record<string, number>>("minesweeper", "best", {})
  );

  const flagCount = createMemo(() => flagged().filter(Boolean).length);
  const remaining = () => diff().mines - flagCount();
  const best = () => bests()[diff().id];

  function reset(idx: number): void {
    setDiffIdx(idx);
    const d = MS_DIFFICULTIES[idx];
    const n = d.cols * d.rows;
    setMines(null);
    setNumbers(new Array<number>(n).fill(0));
    setRevealed(new Array<boolean>(n).fill(false));
    setFlagged(new Array<boolean>(n).fill(false));
    setStatus("playing");
    setSeconds(0);
  }
  reset(0);

  /* タイマー: 初手後〜決着まで1秒ごとに進める */
  createEffect(
    () => (status() === "playing" && mines() !== null ? 1000 : null),
    (ms) => {
      if (ms == null) return;
      const id = setInterval(() => setSeconds((s) => s + 1), ms);
      return () => clearInterval(id);
    }
  );

  function ensureBoard(firstIdx: number): { m: boolean[]; nums: number[] } {
    const existing = mines();
    if (existing) return { m: existing, nums: numbers() };
    const d = diff();
    const m = generateMines(d.cols, d.rows, d.mines, firstIdx);
    const nums = computeNumbers(d.cols, d.rows, m);
    setMines(m);
    setNumbers(nums);
    return { m, nums };
  }

  function reveal(i: number): void {
    if (status() !== "playing" || revealed()[i] || flagged()[i]) return;
    const { m, nums } = ensureBoard(i);
    const next = revealCells(diff().cols, diff().rows, m, nums, revealed(), flagged(), i);
    setRevealed(next);
    if (m[i]) {
      // 全地雷を表示して敗北
      setRevealed(m.map((isMine, j) => (isMine ? true : next[j])));
      setStatus("lost");
      return;
    }
    if (isWin(m, next)) {
      setStatus("won");
      const id = diff().id;
      const prev = bests()[id];
      if (prev == null || seconds() < prev) {
        const all = { ...bests(), [id]: seconds() };
        setBests(all);
        saveRecord("minesweeper", "best", all);
      }
    }
  }

  function toggleFlag(i: number): void {
    if (status() !== "playing" || revealed()[i]) return;
    const next = flagged().slice();
    next[i] = !next[i];
    setFlagged(next);
  }

  function onCellClick(i: number): void {
    if (flagMode()) toggleFlag(i);
    else reveal(i);
  }

  /* 長押しでフラグ（モバイル用） */
  let pressTimer: ReturnType<typeof setTimeout> | null = null;
  let longPressed = false;
  function onPointerDown(i: number): void {
    longPressed = false;
    pressTimer = setTimeout(() => {
      longPressed = true;
      toggleFlag(i);
    }, 450);
  }
  function onPointerUp(): void {
    if (pressTimer) clearTimeout(pressTimer);
    pressTimer = null;
  }

  return (
    <main class="page wide">
      <header class="game-head">
        <h1>マインスイーパ</h1>
        <p>地雷を踏まずに、すべてのマスを開く</p>
      </header>

      <nav class="toolbar" aria-label="画面移動">
        <a class="btn btn--ghost" href={url("/")}>← ハブ</a>
      </nav>

      <div class="toolbar">
        <div class="seg" role="group" aria-label="難易度">
          <For each={MS_DIFFICULTIES}>
            {(d, i) => (
              <button
                type="button"
                data-diff={i()}
                aria-pressed={diffIdx() === i() ? "true" : "false"}
                onClick={() => { if (diffIdx() !== i()) reset(i()); }}
              >
                {d.label}
              </button>
            )}
          </For>
        </div>
        <button class="btn btn--primary" type="button" onClick={() => reset(diffIdx())}>
          リスタート
        </button>
      </div>

      <section class="stats" aria-label="状態">
        <div class="stat"><div class="label">残り地雷</div><div class="value">{remaining()}</div></div>
        <div class="stat"><div class="label">時間</div><div class="value">{seconds()} 秒</div></div>
        <div class="stat"><div class="label">ベスト</div><div class="value">{best() == null ? "―" : best() + " 秒"}</div></div>
      </section>

      <div class="toolbar">
        <button
          class="btn"
          type="button"
          aria-pressed={flagMode() ? "true" : "false"}
          onClick={() => setFlagMode((v) => !v)}
        >
          {flagMode() ? "🚩 フラグモード（タップで旗）" : "⛏ 開くモード（タップで開く）"}
        </button>
      </div>

      <Show when={status() !== "playing"}>
        <div class="game-banner">
          <div>
            <div class="msg">{status() === "won" ? "クリア！ " + seconds() + " 秒で全マスを開きました。" : "地雷を踏んでしまいました。"}</div>
            <div class="sub">記録はこのブラウザに保存されます。</div>
          </div>
          <div class="spacer" />
          <button class="btn btn--primary" type="button" onClick={() => reset(diffIdx())}>
            もう一度
          </button>
        </div>
      </Show>

      <div class="board-frame">
        <div
          class="ms-board"
          style={{ "grid-template-columns": "repeat(" + diff().cols + ", 1fr)" }}
        >
          <For each={Array.from({ length: total() }, (_, i) => i)}>
            {(i) => (
              <button
                type="button"
                class={["ms-cell", {
                  open: revealed()[i],
                  mine: revealed()[i] && (mines()?.[i] ?? false),
                }]}
                data-num={!revealed()[i] || (mines()?.[i] ?? false) ? undefined : numbers()[i] || undefined}
                aria-label={"マス " + (i + 1)}
                onClick={() => { if (!longPressed) onCellClick(i); }}
                onContextMenu={(e) => { e.preventDefault(); toggleFlag(i); }}
                onPointerDown={() => onPointerDown(i)}
                onPointerUp={onPointerUp}
                onPointerLeave={onPointerUp}
              >
                {flagged()[i] && !revealed()[i]
                  ? "🚩"
                  : revealed()[i]
                    ? (mines()?.[i] ? "💣" : numbers()[i] > 0 ? numbers()[i] : "")
                    : ""}
              </button>
            )}
          </For>
        </div>
      </div>

      <details class="panel">
        <summary>遊び方 <span class="chev">▼</span></summary>
        <div class="body">
          <p>マスを開くと、その周囲8マスにある地雷の数が表示されます。数字を手がかりに、地雷のありかを推理してすべての安全なマスを開けばクリアです。</p>
          <p>最初のクリックで地雷を踏むことはありません。地雷だと思うマスには、右クリックか長押し、またはフラグモードで旗を立てられます。</p>
        </div>
      </details>
    </main>
  );
}
