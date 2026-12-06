// 神経衰弱 ゲーム画面（ルート: /memory）
// ロジックは src/games/memory.ts。
import { createSignal, For, Show, onCleanup } from "solid-js";
import { url } from "../link.js";
import {
  MM_DIFFICULTIES, MM_GLYPHS, createDeck, isPair, matchedPairs, isCleared,
} from "../games/memory.js";
import { loadRecord, saveRecord } from "../games/records.js";

interface MmBest { moves: number; seconds: number }

export default function Memory() {
  const [diffIdx, setDiffIdx] = createSignal(1);
  const diff = () => MM_DIFFICULTIES[diffIdx()];
  const [deck, setDeck] = createSignal<number[]>([]);
  const [open, setOpen] = createSignal<number[]>([]); // 現在めくっている（最大2）
  const [matched, setMatched] = createSignal<ReadonlySet<number>>(new Set<number>());
  const [moves, setMoves] = createSignal(0);
  const [seconds, setSeconds] = createSignal(0);
  const [started, setStarted] = createSignal(false);
  const [bests, setBests] = createSignal<Record<string, MmBest>>(
    loadRecord<Record<string, MmBest>>("memory", "best", {})
  );
  let lock = false;
  let timer: ReturnType<typeof setInterval> | undefined;

  const cleared = () => deck().length > 0 && isCleared(matched(), diff().pairs);
  const best = () => bests()[diff().id];

  function stopTimer(): void { if (timer) { clearInterval(timer); timer = undefined; } }
  onCleanup(stopTimer);

  function newGame(idx: number): void {
    stopTimer();
    setDiffIdx(idx);
    setDeck(createDeck(MM_DIFFICULTIES[idx].pairs));
    setOpen([]);
    setMatched(new Set<number>());
    setMoves(0);
    setSeconds(0);
    setStarted(false);
    lock = false;
  }
  newGame(1);

  function flip(i: number): void {
    if (lock || cleared()) return;
    if (matched().has(i) || open().includes(i)) return;
    if (!started()) {
      setStarted(true);
      timer = setInterval(() => setSeconds(seconds() + 1), 1000);
    }
    const next = [...open(), i];
    setOpen(next);
    if (next.length < 2) return;
    const nextMoves = moves() + 1;
    setMoves(nextMoves);
    const [a, b] = next;
    if (isPair(deck()[a], deck()[b])) {
      const m = new Set(matched());
      m.add(a); m.add(b);
      setMatched(m);
      setOpen([]);
      if (isCleared(m, diff().pairs)) {
        stopTimer();
        const id = diff().id;
        const cur = bests()[id];
        const entry = { moves: nextMoves, seconds: seconds() };
        if (!cur || entry.moves < cur.moves || (entry.moves === cur.moves && entry.seconds < cur.seconds)) {
          const all = { ...bests(), [id]: entry };
          setBests(all);
          saveRecord("memory", "best", all);
        }
      }
    } else {
      lock = true;
      setTimeout(() => { setOpen([]); lock = false; }, 750);
    }
  }

  return (
    <main class="page">
      <header class="game-head">
        <h1>神経衰弱</h1>
        <p>カードを2枚めくって、同じ絵柄をそろえる</p>
      </header>

      <nav class="toolbar" aria-label="画面移動">
        <a class="btn btn--ghost" href={url("/")}>← ハブ</a>
      </nav>

      <div class="toolbar">
        <div class="seg" role="group" aria-label="難易度">
          <For each={MM_DIFFICULTIES}>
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
          シャッフルし直す
        </button>
      </div>

      <section class="stats" aria-label="記録">
        <div class="stat"><div class="label">手数</div><div class="value">{moves()}</div></div>
        <div class="stat"><div class="label">ペア</div><div class="value">{matchedPairs(matched(), diff().pairs)} / {diff().pairs}</div></div>
        <div class="stat"><div class="label">タイム</div><div class="value">{seconds()} 秒</div></div>
        <div class="stat"><div class="label">ベスト</div><div class="value">{best() ? best()!.moves + " 手 / " + best()!.seconds + " 秒" : "―"}</div></div>
      </section>

      <Show when={cleared()}>
        <div class="game-banner">
          <div>
            <div class="msg">クリア！ {moves()} 手・{seconds()} 秒で全ペアそろいました。</div>
            <div class="sub">記録はこのブラウザに保存されます。</div>
          </div>
          <div class="spacer" />
          <button class="btn btn--primary" type="button" onClick={() => newGame(diffIdx())}>
            もう一度
          </button>
        </div>
      </Show>

      <div class="board-frame">
        <div class="mm-board" style={{ "grid-template-columns": "repeat(" + diff().cols + ", 1fr)" }}>
          <For each={deck()}>
            {(v, i) => {
              const faceUp = () => open().includes(i()) || matched().has(i());
              return (
                <button
                  type="button"
                  class={["mm-card", { up: faceUp(), done: matched().has(i()) }]}
                  data-value={v}
                  aria-label={faceUp() ? "カード " + MM_GLYPHS[v - 1] : "裏向きのカード " + (i() + 1)}
                  aria-pressed={faceUp() ? "true" : "false"}
                  onClick={() => flip(i())}
                >
                  {faceUp() ? MM_GLYPHS[v - 1] : "?"}
                </button>
              );
            }}
          </For>
        </div>
      </div>

      <details class="panel">
        <summary>遊び方 <span class="chev">▼</span></summary>
        <div class="body">
          <p>カードをタップするとめくれます。2枚めくって絵柄が同じならそのまま表向きになり、違えば伏せ戻ります。全部のペアをそろえればクリアです。</p>
          <p>難易度はペアの数です。手数とタイムのベスト記録が残ります。</p>
        </div>
      </details>
    </main>
  );
}
