// タングラム ゲーム画面（ルート: /tangram）
// ピースをドラッグで動かし、回転ボタンやダブルタップで45°回す。
// 解の近くで離すと吸着する。平行四辺形だけ反転ボタンがある。
// ロジックは src/games/tangram.ts。
import { createSignal, For, Show } from "solid-js";
import { url } from "../link.js";
import {
  TG_PIECES, TG_DIFFICULTIES, TG_TRAY, TG_VIEW, pieceById, transformVerts,
  findSnap, isSnapped,
} from "../games/tangram.js";
import type { TgTransform } from "../games/tangram.js";
import { loadRecord, saveRecord } from "../games/records.js";

const PIECE_CLASSES: Record<string, string> = {
  large1: "tg-p0", large2: "tg-p1", medium: "tg-p2", small1: "tg-p3",
  square: "tg-p4", small2: "tg-p5", para: "tg-p6",
};

interface TgRecords {
  cleared: Record<string, boolean>;
  best: Record<string, number>;
}

type PieceState = Record<string, TgTransform>;

function pointsAttr(verts: Array<[number, number]>): string {
  return verts.map(([x, y]) => `${x.toFixed(3)},${y.toFixed(3)}`).join(" ");
}

export default function Tangram() {
  const [diffIdx, setDiffIdx] = createSignal(0);
  const [puzzleIdx, setPuzzleIdx] = createSignal(0);
  const diff = () => TG_DIFFICULTIES[diffIdx()];
  const puzzle = () => diff().puzzles[puzzleIdx()];
  const [pieces, setPieces] = createSignal<PieceState>({ ...TG_TRAY });
  const [order, setOrder] = createSignal<string[]>(TG_PIECES.map((p) => p.id));
  const [selected, setSelected] = createSignal<string | null>(null);
  const [actions, setActions] = createSignal(0);
  const [message, setMessage] = createSignal("");
  const [records, setRecords] = createSignal<TgRecords>(
    loadRecord<TgRecords>("tangram", "records", { cleared: {}, best: {} })
  );

  let svgRef: SVGSVGElement | undefined;
  let drag: { id: string; dx: number; dy: number; moved: boolean } | null = null;

  const key = () => diff().id + "/" + puzzleIdx();
  const snappedIds = () => {
    const sol = puzzle().solutions;
    return TG_PIECES
      .filter((p) => isSnapped(p, pieces()[p.id], sol[p.id]))
      .map((p) => p.id);
  };
  const cleared = () => snappedIds().length === TG_PIECES.length;
  const best = () => records().best[key()];

  function start(dIdx: number, pIdx: number): void {
    setDiffIdx(dIdx);
    setPuzzleIdx(pIdx);
    setPieces({ ...TG_TRAY });
    setOrder(TG_PIECES.map((p) => p.id));
    setSelected(null);
    setActions(0);
    setMessage("");
  }

  function recordClear(actionCount: number): void {
    const k = key();
    const rec = records();
    const newBest = rec.best[k] == null || actionCount < rec.best[k] ? actionCount : rec.best[k];
    const all: TgRecords = {
      cleared: { ...rec.cleared, [k]: true },
      best: { ...rec.best, [k]: newBest },
    };
    setRecords(all);
    saveRecord("tangram", "records", all);
  }

  function afterChange(next: PieceState, actionCount: number): void {
    setPieces(next);
    const sol = puzzle().solutions;
    const allSnapped = TG_PIECES.every((p) => isSnapped(p, next[p.id], sol[p.id]));
    if (allSnapped) recordClear(actionCount);
  }

  function toSvg(e: PointerEvent): [number, number] {
    const rect = svgRef!.getBoundingClientRect();
    return [
      TG_VIEW.x + ((e.clientX - rect.left) / rect.width) * TG_VIEW.w,
      TG_VIEW.y + ((e.clientY - rect.top) / rect.height) * TG_VIEW.h,
    ];
  }

  function onPieceDown(e: PointerEvent, id: string): void {
    if (snappedIds().includes(id)) return;
    e.preventDefault();
    (e.target as Element).setPointerCapture(e.pointerId);
    const [px, py] = toSvg(e);
    const t = pieces()[id];
    drag = { id, dx: t.cx - px, dy: t.cy - py, moved: false };
    setSelected(id);
    setOrder([...order().filter((o) => o !== id), id]);
    setMessage("");
  }

  function onMove(e: PointerEvent): void {
    if (!drag) return;
    const [px, py] = toSvg(e);
    const cur = pieces()[drag.id];
    const next = { ...pieces(), [drag.id]: { ...cur, cx: px + drag.dx, cy: py + drag.dy } };
    drag.moved = true;
    setPieces(next);
  }

  function onUp(): void {
    if (!drag) return;
    const id = drag.id;
    const wasMoved = drag.moved;
    drag = null;
    if (!wasMoved) return;
    const count = actions() + 1;
    setActions(count);
    const piece = pieceById(id);
    const snapped = findSnap(piece, pieces()[id], puzzle().solutions[id]);
    if (snapped) {
      afterChange({ ...pieces(), [id]: snapped }, count);
    }
  }

  function rotateSelected(dirSign: 1 | -1): void {
    const id = selected();
    if (!id || snappedIds().includes(id)) return;
    const cur = pieces()[id];
    const count = actions() + 1;
    setActions(count);
    const rotated: TgTransform = { ...cur, rot: (cur.rot + dirSign * 45 + 360) % 360 };
    const snapped = findSnap(pieceById(id), rotated, puzzle().solutions[id]);
    afterChange({ ...pieces(), [id]: snapped ?? rotated }, count);
  }

  function flipSelected(): void {
    const id = selected();
    if (!id || snappedIds().includes(id)) return;
    const cur = pieces()[id];
    const count = actions() + 1;
    setActions(count);
    const flipped: TgTransform = { ...cur, flip: !cur.flip };
    const snapped = findSnap(pieceById(id), flipped, puzzle().solutions[id]);
    afterChange({ ...pieces(), [id]: snapped ?? flipped }, count);
  }

  function onPieceDblClick(id: string): void {
    if (snappedIds().includes(id)) return;
    setSelected(id);
    rotateSelected(1);
  }

  const selPiece = () => {
    const id = selected();
    return id ? pieceById(id) : null;
  };

  return (
    <main class="page">
      <header class="game-head">
        <h1>タングラム</h1>
        <p>7つのピースを動かして、シルエットの形を作る</p>
      </header>

      <nav class="toolbar" aria-label="画面移動">
        <a class="btn btn--ghost" href={url("/")}>← ハブ</a>
      </nav>

      <div class="toolbar">
        <div class="seg" role="group" aria-label="難易度">
          <For each={TG_DIFFICULTIES}>
            {(d, i) => (
              <button
                type="button"
                data-diff={i()}
                aria-pressed={diffIdx() === i() ? "true" : "false"}
                onClick={() => { if (diffIdx() !== i()) start(i(), 0); }}
              >
                {d.label}
              </button>
            )}
          </For>
        </div>
        <div class="seg" role="group" aria-label="問題">
          <For each={diff().puzzles}>
            {(p, i) => (
              <button
                type="button"
                data-puzzle={i()}
                aria-pressed={puzzleIdx() === i() ? "true" : "false"}
                onClick={() => { if (puzzleIdx() !== i()) start(diffIdx(), i()); }}
              >
                {p.name}
                {records().cleared[diff().id + "/" + i()] ? " ✓" : ""}
              </button>
            )}
          </For>
        </div>
        <button class="btn btn--primary" type="button" onClick={() => start(diffIdx(), puzzleIdx())}>
          置き直す
        </button>
      </div>

      <section class="stats cols-4" aria-label="記録">
        <div class="stat"><div class="label">はまったピース</div><div class="value">{snappedIds().length} / 7</div></div>
        <div class="stat"><div class="label">操作回数</div><div class="value">{actions()}</div></div>
        <div class="stat"><div class="label">ベスト</div><div class="value">{best() == null ? "―" : best() + " 回"}</div></div>
        <div class="stat">
          <div class="label">クリア済み</div>
          <div class="value">
            {Object.keys(records().cleared).length} / {TG_DIFFICULTIES.reduce((n, d) => n + d.puzzles.length, 0)}
          </div>
        </div>
      </section>

      <Show when={message()}>
        <p class="rv-message" role="status">{message()}</p>
      </Show>

      <Show when={cleared()}>
        <div class="game-banner">
          <div>
            <div class="msg">クリア！ {actions()} 回の操作でシルエットが完成しました</div>
            <div class="sub">記録はこのブラウザに保存されます。</div>
          </div>
          <div class="spacer" />
          <button class="btn btn--primary" type="button" onClick={() => start(diffIdx(), puzzleIdx())}>
            もう一度
          </button>
        </div>
      </Show>

      <div class="board-frame">
        <svg
          ref={svgRef}
          class="tg-svg"
          viewBox={`${TG_VIEW.x} ${TG_VIEW.y} ${TG_VIEW.w} ${TG_VIEW.h}`}
          role="application"
          aria-label="タングラム盤面"
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
        >
          {/* シルエット（解ポリゴンの重ね描き） */}
          <g class="tg-silhouette">
            <For each={TG_PIECES}>
              {(p) => (
                <polygon
                  points={pointsAttr(puzzle().solutions[p.id])}
                  class={diff().guide ? "guide" : undefined}
                />
              )}
            </For>
          </g>
          {/* トレイの目安線 */}
          <line x1={TG_VIEW.x + 0.3} y1={6.2} x2={TG_VIEW.x + TG_VIEW.w - 0.3} y2={6.2} class="tg-trayline" />
          {/* ピース */}
          <For each={order()}>
            {(id) => {
              const piece = pieceById(id);
              const isSnappedNow = () => snappedIds().includes(id);
              return (
                <polygon
                  points={pointsAttr(transformVerts(piece, pieces()[id]))}
                  class={
                    "tg-piece " + PIECE_CLASSES[id] +
                    (selected() === id ? " sel" : "") +
                    (isSnappedNow() ? " snapped" : "")
                  }
                  role="button"
                  aria-label={piece.name + (isSnappedNow() ? "（はまっています）" : "")}
                  aria-pressed={selected() === id ? "true" : "false"}
                  onPointerDown={(e) => onPieceDown(e, id)}
                  onDblClick={() => onPieceDblClick(id)}
                />
              );
            }}
          </For>
        </svg>
      </div>

      <Show when={selPiece() && !snappedIds().includes(selected()!)}>
        <div class="toolbar rh-stepbar">
          <span>{selPiece()!.name}:</span>
          <button class="btn" type="button" onClick={() => rotateSelected(-1)}>左へ 45°</button>
          <button class="btn" type="button" onClick={() => rotateSelected(1)}>右へ 45°</button>
          <Show when={selected() === "para"}>
            <button class="btn" type="button" onClick={flipSelected}>裏返す</button>
          </Show>
        </div>
      </Show>

      <details class="panel">
        <summary>遊び方 <span class="chev">▼</span></summary>
        <div class="body">
          <p>下のトレイにあるピースをドラッグして、上のシルエットに合わせます。ピースを選んでボタンで45°ずつ回転、ダブルタップでも回ります。位置と角度が合うと自動で吸着します。</p>
          <p>平行四辺形だけは裏返さないと合わないことがあります。選んだときに「裏返す」ボタンが出ます。</p>
          <p>かんたんではピースの境界線（ガイド）がシルエットに表示されます。ふつう・むずかしいはガイドなしで、形も複雑になります。</p>
        </div>
      </details>
    </main>
  );
}
