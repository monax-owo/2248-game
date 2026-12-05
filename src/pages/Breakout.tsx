// ブロック崩し ゲーム画面（ルート: /breakout）
// ロジックは src/games/breakout.ts。操作: ポインタ移動 / 矢印キー、クリックやスペースで発射。
import { createSignal, For, Show, onCleanup } from "solid-js";
import { url } from "../link.js";
import {
  BK_COLS, BK_PADDLE_Y, BK_DIFFICULTIES, createGame, launch, setPaddle,
  stepGame, brickRect, bricksLeft,
} from "../games/breakout.js";
import type { BkState } from "../games/breakout.js";
import { loadRecord, saveRecord } from "../games/records.js";

const ROW_CLASSES = ["bk-r0", "bk-r1", "bk-r2", "bk-r3", "bk-r4"];

export default function Breakout() {
  const [diffIdx, setDiffIdx] = createSignal(1);
  const diff = () => BK_DIFFICULTIES[diffIdx()];
  const [state, setState] = createSignal<BkState>(createGame(BK_DIFFICULTIES[1]));
  const [bests, setBests] = createSignal<Record<string, number>>(
    loadRecord<Record<string, number>>("breakout", "best", {})
  );
  let raf = 0;
  let lastTs = 0;
  let keys = { left: false, right: false };
  let boardEl: SVGSVGElement | undefined;

  const best = () => bests()[diff().id];

  function saveBest(score: number): void {
    const id = diff().id;
    if (best() == null || score > best()!) {
      const all = { ...bests(), [id]: score };
      setBests(all);
      saveRecord("breakout", "best", all);
    }
  }

  function loop(ts: number): void {
    const dt = Math.min(0.033, lastTs ? (ts - lastTs) / 1000 : 0.016);
    lastTs = ts;
    let s = state();
    if (keys.left || keys.right) {
      const speed = 90 * dt * (keys.right ? 1 : -1);
      s = setPaddle(s, s.paddleX + speed, diff());
    }
    if (s.phase === "playing") {
      s = stepGame(s, dt, diff());
      if (s.phase === "over" || s.phase === "clear") saveBest(s.score);
      setState(s);
    } else if (keys.left || keys.right) {
      setState(s);
    }
    raf = requestAnimationFrame(loop);
  }
  raf = requestAnimationFrame(loop);
  onCleanup(() => cancelAnimationFrame(raf));

  function newGame(idx: number): void {
    setDiffIdx(idx);
    setState(createGame(BK_DIFFICULTIES[idx]));
  }
  function doLaunch(): void {
    setState(launch(state(), diff()));
  }

  function pointerToGameX(clientX: number): number {
    if (!boardEl) return 50;
    const r = boardEl.getBoundingClientRect();
    return ((clientX - r.left) / r.width) * 100;
  }

  const onKey = (e: KeyboardEvent) => {
    if (e.key === "ArrowLeft") { keys.left = true; e.preventDefault(); }
    if (e.key === "ArrowRight") { keys.right = true; e.preventDefault(); }
    if (e.key === " ") { e.preventDefault(); doLaunch(); }
  };
  const onKeyUp = (e: KeyboardEvent) => {
    if (e.key === "ArrowLeft") keys.left = false;
    if (e.key === "ArrowRight") keys.right = false;
  };
  window.addEventListener("keydown", onKey);
  window.addEventListener("keyup", onKeyUp);
  onCleanup(() => {
    window.removeEventListener("keydown", onKey);
    window.removeEventListener("keyup", onKeyUp);
  });

  const brickEls = () => state().bricks.map((alive, i) => ({ alive, rect: brickRect(i), row: Math.floor(i / BK_COLS) }));

  return (
    <main class="page">
      <header class="game-head">
        <h1>ブロック崩し</h1>
        <p>パドルでボールを跳ね返して、ブロックを全部消す</p>
      </header>

      <nav class="toolbar" aria-label="画面移動">
        <a class="btn btn--ghost" href={url("/")}>← ハブ</a>
      </nav>

      <div class="toolbar">
        <div class="seg" role="group" aria-label="難易度">
          <For each={BK_DIFFICULTIES}>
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
        <div class="stat"><div class="label">スコア</div><div class="value">{state().score}</div></div>
        <div class="stat"><div class="label">残りブロック</div><div class="value">{bricksLeft(state().bricks)}</div></div>
        <div class="stat"><div class="label">残機</div><div class="value">{state().lives}</div></div>
        <div class="stat"><div class="label">ベスト</div><div class="value">{best() == null ? "―" : best()}</div></div>
      </section>

      <Show when={state().phase === "clear" || state().phase === "over"}>
        <div class="game-banner">
          <div>
            <div class="msg">{state().phase === "clear" ? "クリア！ 全ブロック消去。" : "ゲームオーバー。"}スコア {state().score}</div>
            <div class="sub">記録はこのブラウザに保存されます。</div>
          </div>
          <div class="spacer" />
          <button class="btn btn--primary" type="button" onClick={() => newGame(diffIdx())}>
            もう一度
          </button>
        </div>
      </Show>

      <div class="board-frame">
        <svg
          ref={boardEl}
          class="bk-svg"
          viewBox="0 0 100 100"
          role="application"
          aria-label="ブロック崩しのフィールド"
          onPointerMove={(e) => setState(setPaddle(state(), pointerToGameX(e.clientX), diff()))}
          onPointerDown={(e) => { setState(setPaddle(state(), pointerToGameX(e.clientX), diff())); doLaunch(); }}
        >
          <For each={brickEls()}>
            {(b) => (
              <Show when={b.alive}>
                <rect class={"bk-brick " + ROW_CLASSES[b.row]} x={b.rect.x} y={b.rect.y} width={b.rect.w} height={b.rect.h} rx={1} />
              </Show>
            )}
          </For>
          <rect
            class="bk-paddle"
            x={state().paddleX - diff().paddleWidth / 2}
            y={BK_PADDLE_Y}
            width={diff().paddleWidth}
            height={2.4}
            rx={1.2}
          />
          <circle class="bk-ball" cx={state().ball.x} cy={state().ball.y} r={1.7} />
        </svg>
      </div>
      <p class="bk-hint">
        {state().phase === "ready" ? "クリック／スペースで発射" : "ポインタ移動か ← → キーでパドルを動かします"}
      </p>

      <details class="panel">
        <summary>遊び方 <span class="chev">▼</span></summary>
        <div class="body">
          <p>パドルを動かしてボールを跳ね返し、ブロックに当てて消します。全部消せばクリア、ボールを下に落とすと残機が減り、無くなるとゲームオーバーです。</p>
          <p>パドルの端に当てるほど、ボールは斜めに返ります。難易度はボールの速さとパドルの幅です。</p>
        </div>
      </details>
    </main>
  );
}
