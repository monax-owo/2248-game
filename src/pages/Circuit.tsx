// Circuit ゲーム画面（ルート: /circuit）
// タイルをタップで90°回転させ、電源から全タイルに通電し、
// 余った端子が無ければクリア。ロジックは src/games/circuit.ts。
import { createSignal, createMemo, For, Show } from "solid-js";
import { url } from "../link.js";
import {
  CIRCUIT_DIFFICULTIES, CIRCUIT_MODES, circuitStatsKey, createPuzzle, evaluate,
  emptySizeStats, tapRotationKeyframes,
} from "../games/circuit.js";
import type { CircuitPuzzle, CircuitStats } from "../games/circuit.js";
import { loadRecord, saveRecord } from "../games/records.js";

const EDGE: Record<number, [number, number]> = { 0: [50, 2], 1: [98, 50], 2: [50, 98], 3: [2, 50] };

/* タイル1枚のSVG文字列（回転0の向きで描き、回転はCSS transformで表す。
   元実装と同じく文字列で組み立て、innerHTML で差し込む） */
function tileSvgString(mask: number, isSource: boolean): string {
  const dirs: number[] = [];
  for (let d = 0; d < 4; d++) if (mask & (1 << d)) dirs.push(d);
  const isCurve =
    dirs.length === 2 &&
    ((dirs[0] + 1) % 4 === dirs[1] || (dirs[1] + 1) % 4 === dirs[0]);
  let paths = "";
  if (isCurve) {
    const p1 = EDGE[dirs[0]], p2 = EDGE[dirs[1]];
    const dstr = "M" + p1[0] + " " + p1[1] + " Q50 50 " + p2[0] + " " + p2[1];
    paths =
      '<path class="wire-under" d="' + dstr + '" stroke-width="17"/>' +
      '<path class="wire" d="' + dstr + '" stroke-width="9"/>';
  } else {
    dirs.forEach((dir) => {
      const p = EDGE[dir];
      const dd = "M50 50 L" + p[0] + " " + p[1];
      paths +=
        '<path class="wire-under" d="' + dd + '" stroke-width="17"/>' +
        '<path class="wire" d="' + dd + '" stroke-width="9"/>';
    });
    paths += '<circle class="node" cx="50" cy="50" r="7.5"/>';
  }
  if (isSource) {
    paths +=
      '<circle class="core-ring" cx="50" cy="50" r="16"/>' +
      '<circle class="core" cx="50" cy="50" r="11"/>' +
      '<path d="M52.5 41 L45.5 51 h4.5 L47.5 59 L55 48.5 h-4.6 z" fill="#fff"/>';
  }
  return '<svg viewBox="0 0 100 100" aria-hidden="true">' + paths + "</svg>";
}

/* 回転アニメーション（表示側のみ）。
   状態の回転は 0〜3 に正規化したまま、タップごとに Web Animations API で
   「現在角度 → +90°」を再生する。270°→0° の境目でも 270→360 と前方向に
   回るため逆回転に見えず、保持する transform は正規化値のまま。
   アニメーション中は CSS transition を切る（素の transform 変更が
   逆方向に遷移して下で見えるのを防ぐ）。 */
const ROTATE_DUR_MS = 160; // CSS の --dur と合わせる
function animateRotation(inner: HTMLElement, fromRot: number): void {
  if (typeof inner.animate !== "function") return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const { fromDeg, toDeg } = tapRotationKeyframes(fromRot);
  inner.style.transition = "none";
  const anim = inner.animate(
    [{ transform: "rotate(" + fromDeg + "deg)" }, { transform: "rotate(" + toDeg + "deg)" }],
    { duration: ROTATE_DUR_MS, easing: "ease" }
  );
  const restore = () => { inner.style.transition = ""; };
  anim.finished.then(restore, restore);
}

export default function Circuit() {
  const [diffIdx, setDiffIdx] = createSignal(1); // ふつう 7×7
  const [modeIdx, setModeIdx] = createSignal(0); // 通常
  const size = () => CIRCUIT_DIFFICULTIES[diffIdx()].size;
  const wrap = () => CIRCUIT_MODES[modeIdx()].wrap;
  const [puzzle, setPuzzle] = createSignal<CircuitPuzzle>(createPuzzle(size()));
  const [moves, setMoves] = createSignal(0);
  const [stats, setStats] = createSignal<CircuitStats>(
    loadRecord<CircuitStats>("circuit", "stats", {})
  );
  const ev = createMemo(() => evaluate(size(), puzzle(), wrap()));
  const sizeStats = () => stats()[circuitStatsKey(size(), wrap())] ?? emptySizeStats();

  function recordPlayFor(sz: number, w: boolean): void {
    const key = circuitStatsKey(sz, w);
    const all = { ...stats() };
    const s = { ...(all[key] ?? emptySizeStats()) };
    s.plays += 1;
    all[key] = s;
    setStats(all);
    saveRecord("circuit", "stats", all);
  }
  recordPlayFor(size(), wrap()); // 初回パズル分

  function regenerate(diffIndex: number, modeIndex: number): void {
    const sz = CIRCUIT_DIFFICULTIES[diffIndex].size;
    const w = CIRCUIT_MODES[modeIndex].wrap;
    setPuzzle(createPuzzle(sz, Math.random, w));
    setMoves(0);
    recordPlayFor(sz, w);
  }

  function newPuzzle(idx: number): void {
    setDiffIdx(idx);
    regenerate(idx, modeIdx());
  }

  function changeMode(idx: number): void {
    setModeIdx(idx);
    regenerate(diffIdx(), idx);
  }

  function rotateTile(i: number, e: MouseEvent): void {
    if (ev().solved) return;
    const p = puzzle();
    const inner = (e.currentTarget as HTMLElement).querySelector<HTMLElement>(".circuit-tile-inner");
    if (inner) animateRotation(inner, p.rot[i]);
    const rot = p.rot.slice();
    rot[i] = (rot[i] + 1) % 4;
    const next: CircuitPuzzle = { base: p.base, rot, source: p.source };
    setPuzzle(next);
    const m = moves() + 1;
    setMoves(m);
    if (evaluate(size(), next, wrap()).solved) {
      const key = circuitStatsKey(size(), wrap());
      const all = { ...stats() };
      const s = { ...(all[key] ?? emptySizeStats()) };
      s.clears += 1;
      if (s.best == null || m < s.best) s.best = m;
      all[key] = s;
      setStats(all);
      saveRecord("circuit", "stats", all);
    }
  }

  return (
    <main class="page">
      <header class="game-head">
        <h1>Circuit</h1>
        <p>タイルを回して、すべての配線に電気を通すパズル</p>
      </header>

      <nav class="toolbar" aria-label="画面移動">
        <a class="btn btn--ghost" href={url("/")}>← ハブ</a>
      </nav>

      <p class="settings-note">
        タイルをタップすると90°回転します。電源（オレンジの丸）からすべてのタイルに電気を通し、余った端子が無い状態にそろえればクリアです。
      </p>

      <div class="toolbar">
        <div class="seg" role="group" aria-label="難易度">
          <For each={CIRCUIT_DIFFICULTIES}>
            {(d, i) => (
              <button
                type="button"
                data-diff={i()}
                aria-pressed={diffIdx() === i() ? "true" : "false"}
                onClick={() => { if (diffIdx() !== i()) newPuzzle(i()); }}
              >
                {d.label}
              </button>
            )}
          </For>
        </div>
        <div class="seg" role="group" aria-label="モード">
          <For each={CIRCUIT_MODES}>
            {(m, i) => (
              <button
                type="button"
                data-mode={m.id}
                aria-pressed={modeIdx() === i() ? "true" : "false"}
                onClick={() => { if (modeIdx() !== i()) changeMode(i()); }}
              >
                {m.label}
              </button>
            )}
          </For>
        </div>
        <button class="btn btn--primary" type="button" onClick={() => newPuzzle(diffIdx())}>
          新しいパズル
        </button>
      </div>

      <Show when={wrap()}>
        <p class="settings-note">
          ラップモード: 盤面の上下左右の縁が繋がっています。右端の端子は左端のタイルと、上の端子は下のタイルと接続します。
        </p>
      </Show>

      <section class="stats cols-4" aria-label="記録">
        <div class="stat"><div class="label">手数</div><div class="value">{moves()}</div></div>
        <div class="stat"><div class="label">通電</div><div class="value">{ev().poweredCount} / {size() * size()}</div></div>
        <div class="stat"><div class="label">ベスト</div><div class="value">{sizeStats().best == null ? "―" : sizeStats().best + " 手"}</div></div>
        <div class="stat"><div class="label">クリア</div><div class="value">{sizeStats().clears} 回</div></div>
      </section>

      <div class="board-frame">
        <div
          class={["circuit-board", { "circuit-board--wrap": wrap() }]}
          style={{ "grid-template-columns": "repeat(" + size() + ", 1fr)" }}
        >
          <For each={Array.from({ length: size() * size() }, (_, i) => i)}>
            {(i) => (
              <button
                type="button"
                class={["circuit-tile", { on: ev().powered[i] }]}
                aria-label={"タイル " + (i + 1)}
                onClick={(e) => rotateTile(i, e)}
              >
                <span
                  class="circuit-tile-inner"
                  style={{ transform: "rotate(" + puzzle().rot[i] * 90 + "deg)" }}
                  innerHTML={tileSvgString(puzzle().base[i], puzzle().source === i)}
                />
              </button>
            )}
          </For>
        </div>
      </div>

      <Show when={ev().solved}>
        <div class="game-banner">
          <div>
            <div class="msg">クリア！ {moves()} 手で全配線に通電しました。</div>
            <div class="sub">記録はこのブラウザに保存されます。</div>
          </div>
          <div class="spacer" />
          <button class="btn btn--primary" type="button" onClick={() => newPuzzle(diffIdx())}>
            次のパズル
          </button>
        </div>
      </Show>

      <details class="panel">
        <summary>遊び方 <span class="chev">▼</span></summary>
        <div class="body">
          <p>タイルをタップするたびに、時計回りに90°回転します。</p>
          <p>配線同士が正しく向き合うと電気が流れ、タイルが灯ります。</p>
          <p>全タイルが灯り、どこにも余った端子が無ければクリアです。</p>
          <p>パズルは必ず解ける形で生成されます。</p>
          <p>ラップモードでは盤面の上下左右の縁が繋がり、端の端子は反対側のタイルと接続します。記録はモードごとに別々に残ります。</p>
        </div>
      </details>
    </main>
  );
}
