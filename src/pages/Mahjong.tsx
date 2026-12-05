// 麻雀ソリティア ゲーム画面（ルート: /mahjong）
// ロジックは src/games/mahjong.ts。フリーな同種ペアをクリックで消す。
import { createSignal, For, Show, createMemo } from "solid-js";
import { url } from "../link.js";
import {
  MJ_DIFFICULTIES, MJ_KIND_LABELS, generateGameRetry,
  freeTileIds, availablePairs, findHint, isStuck,
} from "../games/mahjong.js";
import type { MjGame } from "../games/mahjong.js";
import { loadRecord, saveRecord } from "../games/records.js";

interface MjBest { clears: number; bestSec: number | null }

export default function Mahjong() {
  const [diffIdx, setDiffIdx] = createSignal(1);
  const diff = () => MJ_DIFFICULTIES[diffIdx()];
  const [game, setGame] = createSignal<MjGame>(generateGameRetry(MJ_DIFFICULTIES[1]));
  const [removed, setRemoved] = createSignal<ReadonlySet<number>>(new Set());
  const [selected, setSelected] = createSignal<number | null>(null);
  const [hintPair, setHintPair] = createSignal<[number, number] | null>(null);
  const [startedAt, setStartedAt] = createSignal(Date.now());
  const [clearSec, setClearSec] = createSignal<number | null>(null);
  const [records, setRecords] = createSignal<Record<string, MjBest>>(
    loadRecord<Record<string, MjBest>>("mahjong", "best", {})
  );
  const rec = () => records()[diff().id];

  const free = createMemo(() => freeTileIds(game().tiles, removed()));
  const pairs = createMemo(() => availablePairs(game().tiles, removed()));
  const remaining = () => game().tiles.length - removed().size;
  const cleared = () => remaining() === 0;
  const stuck = createMemo(() => !cleared() && isStuck(game().tiles, removed()));

  function start(idx: number): void {
    setDiffIdx(idx);
    setGame(generateGameRetry(MJ_DIFFICULTIES[idx]));
    setRemoved(new Set<number>());
    setSelected(null);
    setHintPair(null);
    setClearSec(null);
    setStartedAt(Date.now());
  }

  function onClear(): void {
    const sec = Math.round((Date.now() - startedAt()) / 1000);
    setClearSec(sec);
    const id = diff().id;
    const prev = records()[id] ?? { clears: 0, bestSec: null };
    const next: MjBest = {
      clears: prev.clears + 1,
      bestSec: prev.bestSec == null ? sec : Math.min(prev.bestSec, sec),
    };
    const all = { ...records(), [id]: next };
    setRecords(all);
    saveRecord("mahjong", "best", all);
  }

  function tap(id: number): void {
    if (cleared() || stuck()) return;
    if (!free().has(id)) return;
    setHintPair(null);
    const sel = selected();
    const tile = game().tiles[id];
    if (sel === null) {
      setSelected(id);
      return;
    }
    if (sel === id) {
      setSelected(null);
      return;
    }
    const selTile = game().tiles[sel];
    if (selTile.kind === tile.kind) {
      const next = new Set(removed());
      next.add(sel);
      next.add(id);
      setRemoved(next);
      setSelected(null);
      if (next.size >= game().tiles.length) onClear();
    } else {
      setSelected(id);
    }
  }

  function showHint(): void {
    const h = findHint(game().tiles, removed());
    setHintPair(h);
    setSelected(null);
  }

  return (
    <main class="page">
      <header class="game-head">
        <h1>麻雀ソリティア</h1>
        <p>上に牌がなく、左右どちらかが空いている「フリーな」同種ペアを消していくパズル</p>
      </header>

      <nav class="toolbar" aria-label="画面移動">
        <a class="btn btn--ghost" href={url("/")}>← ハブ</a>
      </nav>

      <div class="toolbar">
        <div class="seg" role="group" aria-label="難易度">
          <For each={MJ_DIFFICULTIES}>
            {(d, i) => (
              <button
                type="button"
                data-diff={i()}
                aria-pressed={diffIdx() === i() ? "true" : "false"}
                onClick={() => start(i())}
              >
                {d.label}
              </button>
            )}
          </For>
        </div>
        <button class="btn btn--primary" type="button" onClick={() => start(diffIdx())}>
          新しい配置
        </button>
        <button class="btn" type="button" onClick={showHint} disabled={cleared() || stuck()}>
          ヒント
        </button>
      </div>

      <section class="stats" aria-label="記録">
        <div class="stat"><div class="label">残り牌</div><div class="value">{remaining()} 枚</div></div>
        <div class="stat"><div class="label">消せるペア</div><div class="value">{pairs().length} 組</div></div>
        <div class="stat"><div class="label">クリア回数</div><div class="value">{rec()?.clears ?? 0} 回</div></div>
        <div class="stat"><div class="label">最速クリア</div><div class="value">{rec()?.bestSec == null ? "―" : rec()!.bestSec + " 秒"}</div></div>
      </section>

      <Show when={cleared()}>
        <div class="game-banner">
          <div>
            <div class="msg">全消しクリア！ {clearSec()} 秒でした。</div>
            <div class="sub">記録はこのブラウザに保存されます。</div>
          </div>
          <div class="spacer" />
          <button class="btn btn--primary" type="button" onClick={() => start(diffIdx())}>
            もう一度
          </button>
        </div>
      </Show>
      <Show when={stuck()}>
        <div class="game-banner">
          <div>
            <div class="msg">手詰まりです。消せるペアが残っていません（残り {remaining()} 枚）。</div>
            <div class="sub">配置は必ず解けるよう生成されています。選び方を変えて再挑戦しましょう。</div>
          </div>
          <div class="spacer" />
          <button class="btn btn--primary" type="button" onClick={() => start(diffIdx())}>
            新しい配置
          </button>
        </div>
      </Show>

      <div class="board-frame">
        <div
          class="mj-board"
          style={{
            "aspect-ratio": game().cols + " / " + game().rows,
            "max-width": game().cols * 62 + "px",
          }}
        >
          <For each={game().tiles}>
            {(t) => (
              <Show when={!removed().has(t.id)}>
                <button
                  type="button"
                  class={[
                    "mj-tile",
                    {
                      free: free().has(t.id),
                      selected: selected() === t.id,
                      hint: hintPair() != null && (hintPair()![0] === t.id || hintPair()![1] === t.id),
                    },
                  ]}
                  style={{
                    left: (t.x * 100) / game().cols + "%",
                    top: (t.y * 100) / game().rows + "%",
                    width: 100 / game().cols + "%",
                    height: 100 / game().rows + "%",
                    "z-index": t.z * 100 + t.y,
                    transform: "translate(" + -t.z * 3 + "px," + -t.z * 5 + "px)",
                  }}
                  aria-label={"牌 " + MJ_KIND_LABELS[t.kind] + (free().has(t.id) ? "（フリー）" : "")}
                  onClick={() => tap(t.id)}
                >
                  <span class="mj-face">{MJ_KIND_LABELS[t.kind]}</span>
                </button>
              </Show>
            )}
          </For>
        </div>
      </div>

      <details class="panel">
        <summary>遊び方 <span class="chev">▼</span></summary>
        <div class="body">
          <p>フリーな牌（上に牌が乗っておらず、左右どちらかが空いている牌）を2枚選ぶと、同種なら消えます。光っている牌がフリーな牌です。</p>
          <p>配置は「必ず解ける」ように生成されています。ただし消す順番を間違えると手詰まりになります。困ったらヒントで消せるペアを1組表示できます。</p>
          <p>難易度で配置の大きさと段数が変わります。</p>
        </div>
      </details>
    </main>
  );
}
