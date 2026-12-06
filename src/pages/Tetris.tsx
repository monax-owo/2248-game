// テトリス ゲーム画面（ルート: /tetris）
// ロジックは src/games/tetris.ts。落下タイマーと入力をこの画面が担う。
import { createSignal, createMemo, createEffect, onCleanup, For, Show } from "solid-js";
import { url } from "../link.js";
import {
  COLS, ROWS, SHAPES, createBoard, createBag, rotateMatrix, isValidPosition,
  placePiece, clearLines, dropY, scoreForLines, dropInterval, levelForLines,
  TETRIS_DIFFICULTIES,
} from "../games/tetris.js";
import type { Board, PieceType } from "../games/tetris.js";
import { loadRecord, saveRecord } from "../games/records.js";

interface Active { type: PieceType; shape: number[][]; x: number; y: number; }
type Status = "playing" | "paused" | "over";

function spawnFor(type: PieceType): Active {
  const shape = SHAPES[type].map((row) => row.slice());
  let firstRow = 0;
  while (firstRow < shape.length && shape[firstRow].every((v) => v === 0)) firstRow++;
  return {
    type,
    shape,
    x: Math.floor((COLS - shape.length) / 2),
    y: -firstRow,
  };
}

export default function Tetris() {
  const [diffIdx, setDiffIdx] = createSignal(0);
  const startLevel = () => TETRIS_DIFFICULTIES[diffIdx()].startLevel;
  const [board, setBoard] = createSignal<Board>(createBoard());
  const [active, setActive] = createSignal<Active | null>(null);
  const [queue, setQueue] = createSignal<PieceType[]>([]);
  const [score, setScore] = createSignal(0);
  const [lines, setLines] = createSignal(0);
  const [status, setStatus] = createSignal<Status>("playing");
  const [bests, setBests] = createSignal<Record<string, number>>(
    loadRecord<Record<string, number>>("tetris", "best", {})
  );
  const level = createMemo(() => levelForLines(lines(), startLevel()));
  const best = () => bests()[TETRIS_DIFFICULTIES[diffIdx()].id] ?? 0;

  function takeNext(q: PieceType[]): { next: PieceType; rest: PieceType[] } {
    const bag = q.length ? q : createBag();
    const [next, ...rest] = bag;
    return { next, rest: rest.length ? rest : createBag() };
  }

  function spawn(b: Board, q: PieceType[], currentScore: number): void {
    const { next, rest } = takeNext(q);
    setQueue(rest);
    const a = spawnFor(next);
    if (!isValidPosition(b, a.shape, a.x, a.y)) {
      setActive(null);
      setStatus("over");
      saveBest(currentScore);
      return;
    }
    setActive(a);
  }

  function saveBest(finalScore: number): void {
    const id = TETRIS_DIFFICULTIES[diffIdx()].id;
    if (finalScore > (bests()[id] ?? 0)) {
      const all = { ...bests(), [id]: finalScore };
      setBests(all);
      saveRecord("tetris", "best", all);
    }
  }

  function newGame(idx: number): void {
    setDiffIdx(idx);
    const b = createBoard();
    setBoard(b);
    setScore(0);
    setLines(0);
    setStatus("playing");
    spawn(b, createBag(), 0);
  }

  function lock(a: Active, bonus = 0): void {
    const placed = placePiece(board(), a.shape, a.x, a.y);
    const cleared = clearLines(placed);
    setBoard(cleared.board);
    const lineScore = cleared.lines ? scoreForLines(cleared.lines, level()) : 0;
    const total = score() + bonus + lineScore;
    if (bonus || lineScore) setScore(total);
    if (cleared.lines) {
      setLines((l) => l + cleared.lines);
    }
    spawn(cleared.board, queue(), total);
  }

  function stepDown(lockIfBlocked: boolean): void {
    const a = active();
    if (!a || status() !== "playing") return;
    if (isValidPosition(board(), a.shape, a.x, a.y + 1)) {
      setActive({ ...a, y: a.y + 1 });
    } else if (lockIfBlocked) {
      lock(a);
    }
  }

  function move(dx: number): void {
    const a = active();
    if (!a || status() !== "playing") return;
    if (isValidPosition(board(), a.shape, a.x + dx, a.y)) setActive({ ...a, x: a.x + dx });
  }

  function rotate(): void {
    const a = active();
    if (!a || status() !== "playing") return;
    if (a.type === 2) return; // O は回転しない
    const rotated = rotateMatrix(a.shape, 1);
    for (const off of [0, -1, 1, -2, 2]) {
      if (isValidPosition(board(), rotated, a.x + off, a.y)) {
        setActive({ ...a, shape: rotated, x: a.x + off });
        return;
      }
    }
  }

  function softDrop(): void {
    const a = active();
    if (!a || status() !== "playing") return;
    if (isValidPosition(board(), a.shape, a.x, a.y + 1)) {
      setActive({ ...a, y: a.y + 1 });
      setScore((s) => s + 1);
    } else {
      lock(a);
    }
  }

  function hardDrop(): void {
    const a = active();
    if (!a || status() !== "playing") return;
    const gy = dropY(board(), a.shape, a.x, a.y);
    lock({ ...a, y: gy }, 2 * (gy - a.y));
  }

  function togglePause(): void {
    if (status() === "playing") setStatus("paused");
    else if (status() === "paused") setStatus("playing");
  }

  /* 落下タイマー（レベルで間隔が変わる。Solid 2.0 の compute/effect 分離形式） */
  createEffect(
    () => (status() === "playing" ? dropInterval(level()) : null),
    (ms) => {
      if (ms == null) return;
      const id = setInterval(() => stepDown(true), ms);
      return () => clearInterval(id);
    }
  );

  /* キーボード操作 */
  function onKey(e: KeyboardEvent): void {
    if (status() === "over") return;
    const k = e.key;
    if (k === "p" || k === "P") { togglePause(); return; }
    if (status() !== "playing") return;
    if (k === "ArrowLeft") { move(-1); e.preventDefault(); }
    else if (k === "ArrowRight") { move(1); e.preventDefault(); }
    else if (k === "ArrowDown") { softDrop(); e.preventDefault(); }
    else if (k === "ArrowUp") { rotate(); e.preventDefault(); }
    else if (k === " ") { hardDrop(); e.preventDefault(); }
  }

  /* スワイプ操作 */
  let touchStart: { x: number; y: number } | null = null;
  function onPointerDown(e: PointerEvent): void {
    touchStart = { x: e.clientX, y: e.clientY };
  }
  function onPointerUp(e: PointerEvent): void {
    if (!touchStart) return;
    const dx = e.clientX - touchStart.x;
    const dy = e.clientY - touchStart.y;
    touchStart = null;
    if (status() !== "playing") return;
    if (Math.abs(dx) < 16 && Math.abs(dy) < 16) { rotate(); return; }
    if (Math.abs(dx) > Math.abs(dy)) {
      const steps = Math.max(1, Math.round(Math.abs(dx) / 28));
      for (let i = 0; i < steps; i++) move(dx > 0 ? 1 : -1);
    } else if (dy > 0) {
      if (dy > 70) hardDrop();
      else softDrop();
    }
  }

  /* コンポーネントは1度だけ実行されるため、初期化は本体で直接行う */
  newGame(0);
  window.addEventListener("keydown", onKey);
  onCleanup(() => window.removeEventListener("keydown", onKey));

  /* 表示用セル: 固定盤面 + ゴースト + 操作中ピース */
  const display = createMemo(() => {
    const cells = board().map((row) => row.slice());
    const ghost = new Set<string>();
    const a = active();
    if (a && status() !== "over") {
      const gy = dropY(board(), a.shape, a.x, a.y);
      for (let y = 0; y < a.shape.length; y++) {
        for (let x = 0; x < a.shape[y].length; x++) {
          if (!a.shape[y][x]) continue;
          const gx = a.x + x, gyy = gy + y;
          if (gyy >= 0 && gyy < ROWS && !cells[gyy][gx]) ghost.add(gyy + "," + gx);
          const by = a.y + y;
          if (by >= 0 && by < ROWS) cells[by][gx] = a.shape[y][x];
        }
      }
    }
    return { cells, ghost };
  });

  const nextType = createMemo<PieceType | null>(() => queue()[0] ?? null);

  return (
    <main class="page">
      <header class="game-head">
        <h1>テトリス</h1>
        <p>ブロックを並べて、横一列をそろえて消す</p>
      </header>

      <nav class="toolbar" aria-label="画面移動">
        <a class="btn btn--ghost" href={url("/")}>← ハブ</a>
      </nav>

      <div class="toolbar">
        <div class="seg" role="group" aria-label="難易度">
          <For each={TETRIS_DIFFICULTIES}>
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
          リスタート
        </button>
      </div>

      <div class="tetris-wrap">
        <div
          class="tetris-board"
          onPointerDown={onPointerDown}
          onPointerUp={onPointerUp}
        >
          <For each={Array.from({ length: ROWS }, (_, r) => r)}>
            {(r) => (
              <For each={Array.from({ length: COLS }, (_, c) => c)}>
                {(c) => (
                  <div
                    class="tetris-cell"
                    data-piece={display().cells[r][c] || undefined}
                    data-ghost={display().ghost.has(r + "," + c) ? "1" : undefined}
                  />
                )}
              </For>
            )}
          </For>
          <Show when={status() === "over"}>
            <div class="tetris-overlay">
              <div class="msg">ゲームオーバー</div>
              <div class="sub">スコア {score().toLocaleString()}</div>
              <button class="btn btn--primary" type="button" onClick={() => newGame(diffIdx())}>
                もう一度
              </button>
            </div>
          </Show>
          <Show when={status() === "paused"}>
            <div class="tetris-overlay">
              <div class="msg">一時停止中</div>
              <button class="btn btn--primary" type="button" onClick={togglePause}>
                再開
              </button>
            </div>
          </Show>
        </div>

        <div class="tetris-side">
          <section class="stats cols-1" aria-label="記録">
            <div class="stat"><div class="label">スコア</div><div class="value">{score().toLocaleString()}</div></div>
            <div class="stat"><div class="label">ライン</div><div class="value">{lines()}</div></div>
            <div class="stat"><div class="label">レベル</div><div class="value">{level()}</div></div>
            <div class="stat"><div class="label">ベスト</div><div class="value">{Math.max(best(), score()).toLocaleString()}</div></div>
          </section>
          <div class="tetris-next" aria-label="次のピース">
            <div class="label">NEXT</div>
            <Show when={nextType()}>
              {(t) => (
                <div
                  class="tetris-next-grid"
                  style={{ "grid-template-columns": "repeat(" + SHAPES[t()][0].length + ", 1fr)" }}
                >
                  <For each={SHAPES[t()]}>
                    {(row) => (
                      <For each={row}>
                        {(v) => <div class="tetris-cell mini" data-piece={v || undefined} />}
                      </For>
                    )}
                  </For>
                </div>
              )}
            </Show>
          </div>
          <button class="btn" type="button" onClick={togglePause}>
            {status() === "paused" ? "再開" : "一時停止"}
          </button>
        </div>
      </div>

      <div class="tetris-controls" aria-label="タッチ操作">
        <button class="btn" type="button" onClick={() => move(-1)} aria-label="左へ">◀</button>
        <button class="btn" type="button" onClick={() => move(1)} aria-label="右へ">▶</button>
        <button class="btn" type="button" onClick={rotate} aria-label="回転">↻</button>
        <button class="btn" type="button" onClick={softDrop} aria-label="ソフトドロップ">↓</button>
        <button class="btn" type="button" onClick={hardDrop} aria-label="ハードドロップ">⤓</button>
      </div>

      <details class="panel">
        <summary>遊び方 <span class="chev">▼</span></summary>
        <div class="body">
          <p>落ちてくるブロックを動かし、横一列を隙間なくそろえると消えます。上まで積み上がるとゲームオーバーです。</p>
          <p>キーボード: ←→ 移動 / ↓ ソフトドロップ / ↑ 回転 / スペース ハードドロップ / P 一時停止。</p>
          <p>タッチ: ボタン操作のほか、盤面のタップで回転、左右スワイプで移動、下スワイプで落下します。</p>
          <p>難易度は開始レベル（落下速度とスコア倍率）です。10ライン消すごとにレベルが上がり、落下が速くなります。</p>
        </div>
      </details>
    </main>
  );
}
