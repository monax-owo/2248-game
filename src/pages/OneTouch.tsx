// 一筆書き ゲーム画面（ルート: /onetouch）
// すべての辺を一度ずつ辿る。ロジックは src/games/onetouch.ts。
import { createSignal, For, Show } from "solid-js";
import { url } from "../link.js";
import {
  OT_DIFFICULTIES, generateGraph, canTraverse, isStuck, edgeKeyOf,
} from "../games/onetouch.js";
import type { OtGraph } from "../games/onetouch.js";
import { loadRecord, saveRecord } from "../games/records.js";

interface OtStats { clears: number; bestMisses: number | null }

export default function OneTouch() {
  const [diffIdx, setDiffIdx] = createSignal(1);
  const diff = () => OT_DIFFICULTIES[diffIdx()];
  const [graph, setGraph] = createSignal<OtGraph>({ nodes: [], edges: [] });
  const [path, setPath] = createSignal<number[]>([]);
  const [misses, setMisses] = createSignal(0);
  const [stats, setStats] = createSignal<Record<string, OtStats>>(
    loadRecord<Record<string, OtStats>>("onetouch", "stats", {})
  );

  const usedKeys = () => {
    const s = new Set<string>();
    const p = path();
    for (let i = 1; i < p.length; i++) s.add(edgeKeyOf(p[i - 1], p[i]));
    return s;
  };
  const current = () => (path().length ? path()[path().length - 1] : -1);
  const cleared = () => graph().edges.length > 0 && usedKeys().size === graph().edges.length;
  const stuck = () => path().length > 0 && !cleared() && isStuck(graph(), usedKeys(), current());
  const remaining = () => graph().edges.length - usedKeys().size;

  function newGame(idx: number): void {
    setDiffIdx(idx);
    const d = OT_DIFFICULTIES[idx];
    setGraph(generateGraph(d.cols, d.rows, d.steps));
    setPath([]);
    setMisses(0);
  }
  newGame(1);

  function tapNode(i: number): void {
    if (cleared()) return;
    const p = path();
    if (p.length === 0) { setPath([i]); return; }
    const cur = p[p.length - 1];
    if (i === cur) return;
    if (canTraverse(graph(), usedKeys(), cur, i)) {
      const next = [...p, i];
      setPath(next);
      const used = new Set<string>();
      for (let k = 1; k < next.length; k++) used.add(edgeKeyOf(next[k - 1], next[k]));
      if (used.size === graph().edges.length) {
        // クリア記録
        const id = diff().id;
        const cur2 = stats()[id] ?? { clears: 0, bestMisses: null };
        const bestMisses = cur2.bestMisses == null ? misses() : Math.min(cur2.bestMisses, misses());
        const all = { ...stats(), [id]: { clears: cur2.clears + 1, bestMisses } };
        setStats(all);
        saveRecord("onetouch", "stats", all);
      } else if (isStuck(graph(), used, i)) {
        setMisses(misses() + 1);
      }
    }
  }

  function undo(): void {
    if (path().length > 0) setPath(path().slice(0, -1));
  }
  function retry(): void {
    setPath([]);
  }

  const px = (v: number) => 10 + v * 80;
  const myStats = () => stats()[diff().id] ?? { clears: 0, bestMisses: null };

  return (
    <main class="page">
      <header class="game-head">
        <h1>一筆書き</h1>
        <p>点を順にタップして、すべての線を一度ずつ辿る</p>
      </header>

      <nav class="toolbar" aria-label="画面移動">
        <a class="btn btn--ghost" href={url("/")}>← ハブ</a>
      </nav>

      <div class="toolbar">
        <div class="seg" role="group" aria-label="難易度">
          <For each={OT_DIFFICULTIES}>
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
          新しい図形
        </button>
      </div>

      <section class="stats" aria-label="記録">
        <div class="stat"><div class="label">残りの線</div><div class="value">{remaining()} / {graph().edges.length}</div></div>
        <div class="stat"><div class="label">行き止まり</div><div class="value">{misses()} 回</div></div>
        <div class="stat"><div class="label">クリア回数</div><div class="value">{myStats().clears} 回</div></div>
      </section>

      <Show when={cleared()}>
        <div class="game-banner">
          <div>
            <div class="msg">クリア！ 全ての線を一度ずつ辿りました（行き止まり {misses()} 回）。</div>
            <div class="sub">記録はこのブラウザに保存されます。</div>
          </div>
          <div class="spacer" />
          <button class="btn btn--primary" type="button" onClick={() => newGame(diffIdx())}>
            次の図形
          </button>
        </div>
      </Show>
      <Show when={stuck()}>
        <div class="game-banner">
          <div>
            <div class="msg">行き止まりです。線が {remaining()} 本残っています。</div>
            <div class="sub">一手戻すか、最初から辿り直してください。</div>
          </div>
          <div class="spacer" />
          <button class="btn btn--primary" type="button" onClick={retry}>
            辿り直す
          </button>
        </div>
      </Show>

      <div class="board-frame">
        <svg class="ot-svg" viewBox="0 0 100 100" role="group" aria-label="一筆書きの図形">
          <For each={graph().edges}>
            {(e) => (
              <line
                class={["ot-edge", { used: usedKeys().has(edgeKeyOf(e[0], e[1])) }]}
                x1={px(graph().nodes[e[0]].x)} y1={px(graph().nodes[e[0]].y)}
                x2={px(graph().nodes[e[1]].x)} y2={px(graph().nodes[e[1]].y)}
              />
            )}
          </For>
          <For each={graph().nodes}>
            {(n, i) => (
              <circle
                class={["ot-node", {
                  current: current() === i(),
                  visited: path().includes(i()),
                }]}
                data-node={i()}
                cx={px(n.x)} cy={px(n.y)} r={current() === i() ? 5 : 4}
                onClick={() => tapNode(i())}
              />
            )}
          </For>
        </svg>
      </div>

      <div class="toolbar">
        <button class="btn" type="button" disabled={path().length === 0} onClick={undo}>
          ← 一手戻す
        </button>
        <button class="btn" type="button" disabled={path().length === 0} onClick={retry}>
          辿り直す
        </button>
      </div>

      <details class="panel">
        <summary>遊び方 <span class="chev">▼</span></summary>
        <div class="body">
          <p>好きな点をタップしてスタートし、線でつながった隣の点を順にタップします。通った線は色が変わり、同じ線は二度通れません。</p>
          <p>すべての線を通ればクリア。途中で進めなくなったら「行き止まり」です。一手戻すか、辿り直してください。図形は必ず一筆書きできる形で作られます。</p>
        </div>
      </details>
    </main>
  );
}
