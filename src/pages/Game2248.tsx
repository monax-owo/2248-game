// 2248 ゲーム画面（ルート: /2248）
// マークアップとクラス名は旧 index.html の静的構造と同一。
// 盤面・スコア等の動的部分は ui.tsx の signal を購読して描く。
import { onSettled, For } from "solid-js";
import { bindDom, settings } from "../state.js";
import { BoardTiles, frame, statsView, overlayView, previewView, mountGame, hideOverlay } from "../ui.js";
import { newGame, undo, valueOf } from "../engine.js";

/* COMPONENT: Legend（タイル凡例。色は CSS パレット変数から） */
function Legend() {
  return (
    <div class="legend" id="tile-legend" aria-label="タイルの色見本">
      <For each={Array.from({ length: 12 }, function (_, i) { return i + 1; })}>
        {function (exp) {
          return (
            <span class="chip" data-exp={String(exp)} data-pattern={String((exp - 1) % 4)}>
              {valueOf(exp).toLocaleString()}
            </span>
          );
        }}
      </For>
    </div>
  );
}

export default function Game2248() {
  onSettled(function () { mountGame(); });
  return (
    <main class="page">
      {/* COMPONENT: Header */}
      <header class="game-head">
        <h1>2248</h1>
        <p>同じ数字をつないで、大きな数字を作るパズル</p>
      </header>

      <nav class="toolbar" aria-label="画面移動">
        <a class="btn btn--ghost" href="/">← ハブ</a>
        <a class="btn btn--ghost" href="/2248/settings">設定</a>
      </nav>

      {/* COMPONENT: Stats */}
      <section class="stats" aria-label="スコア">
        <div class="stat"><div class="label">スコア</div><div class="value">{statsView().score}</div></div>
        <div class="stat"><div class="label">ベスト</div><div class="value">{statsView().best}</div></div>
        <div class="stat"><div class="label">最大タイル</div><div class="value">{statsView().max}</div></div>
      </section>

      {/* COMPONENT: Board */}
      <div class="board-wrap" id="board-wrap" ref={function (el) { bindDom({ wrap: el }); }}>
        <div
          class={["chain-preview", { show: previewView().show }]}
          id="chain-preview"
          ref={function (el) { bindDom({ preview: el }); }}
        >
          <small>合計</small>
          <span id="chain-preview-num" ref={function (el) { bindDom({ previewNum: el }); }}>{previewView().num}</span>
        </div>
        <div
          class="board"
          id="board"
          aria-label="ゲーム盤面"
          ref={function (el) { bindDom({ board: el }); }}
          style={{ "grid-template-columns": "repeat(" + (frame().grid.length ? frame().grid[0].length : settings.cols) + ", 1fr)" }}
        >
          <BoardTiles />
        </div>
        <svg class="chain-line" id="chain-line" aria-hidden="true">
          <polyline id="chain-polyline" points="" ref={function (el) { bindDom({ polyline: el }); }} />
        </svg>

        {/* COMPONENT: Overlay */}
        <div
          class={["overlay", { show: overlayView().show }]}
          id="overlay"
          ref={function (el) { bindDom({ overlay: el }); }}
        >
          <h2 id="overlay-title">{overlayView().title}</h2>
          <p id="overlay-text">{overlayView().text}</p>
          <div class="row">
            <button
              class="btn"
              id="overlay-continue"
              type="button"
              style={{ display: overlayView().canContinue ? undefined : "none" }}
              onClick={function () { hideOverlay(); }}
            >
              続ける
            </button>
            <button
              class="btn btn--primary"
              id="overlay-restart"
              type="button"
              onClick={function () { newGame(); }}
            >
              新しいゲーム
            </button>
          </div>
        </div>
      </div>

      {/* COMPONENT: Toolbar */}
      <div class="toolbar">
        <button
          class="btn"
          id="btn-undo"
          type="button"
          disabled={statsView().undoDisabled}
          onClick={function () { undo(); }}
        >
          {statsView().undoLabel}
        </button>
        <button class="btn btn--primary" id="btn-new" type="button" onClick={function () { newGame(); }}>
          新しいゲーム
        </button>
      </div>

      {/* COMPONENT: How to play */}
      <details class="panel">
        <summary>遊び方 <span class="chev">▼</span></summary>
        <div class="body">
          <p><strong>同じ数字のタイルを2つ以上</strong>、なぞってつなげると合体し、合計以上の2の累乗タイルになります（例：2＋2＋4 → 8）。</p>
          <p>つなげた先では、<strong>同じ数字か、その2倍の数字</strong>へ進めます（例：2→2→4→8→16）。上下左右と斜め、すべての方向に進めます（設定で変更可）。</p>
          <p>指を離すと合体し、空いた場所に新しいタイルが落ちてきます。つなげる組み合わせがなくなったらゲームオーバーです。</p>
          <p><strong>タイルの見分け方：</strong>配色はパステル基調のまま、カラーユニバーサルデザインに基づき、隣り合う数字で色相と明るさを大きく変えています。さらに色だけに頼らず、数字ごとに<strong>模様（無地・斜線・ドット・逆斜線）と細い輪郭</strong>でも区別できます（設定でオフ可）。配色は設定の「テーマ」で<strong>パステル／ネオン</strong>を切り替えられます。ネオンテーマでは模様の代わりに、<strong>チューブ枠・数字グロー・LEDレベルバー・コーナーライト・パルスリング</strong>といった発光パターンで区別でき、設定で1つずつオン／オフできます。ネオンではタイルの<strong>面自体が中心の明るい同色相グラデーションと内側グローで発光</strong>し、数字のグリフも白に近い芯と3層のグローで光ります。背景に落ちる光は盤面全体で1層だけにまとめ、そこで色が混ざり合う軽量な作りにしています。</p>
          <Legend />
        </div>
      </details>
    </main>
  );
}
