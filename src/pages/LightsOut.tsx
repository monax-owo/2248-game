// ライツアウト ゲーム画面（ルート: /lightsout）
// ロジックは src/games/lightsout.ts。
// ブラッシュアップ: 反転パターン（クロス／ランダム）、GF(2) ソルバーによる
// 最短手数の表示とヒント、反転範囲のプレビューを追加（Flip の設計を参考）。
import { createSignal, For, Show } from "solid-js";
import { url } from "../link.js";
import {
  LO_DIFFICULTIES, generate, toggleByPattern, solveMin, isSolved, litCount,
} from "../games/lightsout.js";
import type { LoPattern, LoPatternType } from "../games/lightsout.js";
import { loadRecord, saveRecord } from "../games/records.js";

const PATTERN_LABELS: { id: LoPatternType; label: string }[] = [
  { id: "cross", label: "クロス" },
  { id: "random", label: "ランダム" },
];

export default function LightsOut() {
  const [diffIdx, setDiffIdx] = createSignal(1); // ふつう 4×4
  const [patternType, setPatternType] = createSignal<LoPatternType>("cross");
  const diff = () => LO_DIFFICULTIES[diffIdx()];
  const [cells, setCells] = createSignal<boolean[]>([]);
  const [pattern, setPattern] = createSignal<LoPattern>([]);
  const [minMoves, setMinMoves] = createSignal(0);
  const [moves, setMoves] = createSignal(0);
  const [hintIdx, setHintIdx] = createSignal<number | null>(null);
  const [hoverIdx, setHoverIdx] = createSignal<number | null>(null);
  const [bests, setBests] = createSignal<Record<string, number>>(
    loadRecord<Record<string, number>>("lightsout", "best", {})
  );
  let hintTimer: ReturnType<typeof setTimeout> | undefined;
  const solved = () => isSolved(cells()) && moves() > 0;
  // ベスト記録のキー: クロスは従来キー（難易度 id）、ランダムは分けて保存
  const bestKey = () => (patternType() === "cross" ? diff().id : diff().id + "-random");
  const best = () => bests()[bestKey()];
  // ホバー中のマスが反転させる範囲（プレビュー表示用）
  const previewSet = () => {
    const h = hoverIdx();
    if (h === null || solved()) return null;
    return new Set(pattern()[h] ?? []);
  };

  function newGame(dIdx: number, pType: LoPatternType): void {
    setDiffIdx(dIdx);
    setPatternType(pType);
    const d = LO_DIFFICULTIES[dIdx];
    const puzzle = generate(d.size, pType, d.minBand);
    setCells(puzzle.state);
    setPattern(puzzle.pattern);
    setMinMoves(puzzle.minMoves);
    setMoves(0);
    setHintIdx(null);
    setHoverIdx(null);
  }
  newGame(1, "cross");

  function press(i: number): void {
    if (solved()) return;
    setHintIdx(null);
    const next = toggleByPattern(cells(), pattern(), i);
    setCells(next);
    const m = moves() + 1;
    setMoves(m);
    if (isSolved(next)) {
      const key = bestKey();
      const prev = bests()[key];
      if (prev == null || m < prev) {
        const all = { ...bests(), [key]: m };
        setBests(all);
        saveRecord("lightsout", "best", all);
      }
    }
  }

  function showHint(): void {
    if (solved()) return;
    const sol = solveMin(pattern(), cells());
    if (!sol || sol.length === 0) return;
    setHintIdx(sol[0]);
    if (hintTimer) clearTimeout(hintTimer);
    hintTimer = setTimeout(() => setHintIdx(null), 1600);
  }

  return (
    <main class="page">
      <header class="game-head">
        <h1>ライツアウト</h1>
        <p>押すと周囲も反転するライトを、すべて消す</p>
      </header>

      <nav class="toolbar" aria-label="画面移動">
        <a class="btn btn--ghost" href={url("/")}>← ハブ</a>
      </nav>

      <div class="toolbar">
        <div class="seg" role="group" aria-label="難易度">
          <For each={LO_DIFFICULTIES}>
            {(d, i) => (
              <button
                type="button"
                data-diff={i()}
                aria-pressed={diffIdx() === i() ? "true" : "false"}
                onClick={() => { if (diffIdx() !== i()) newGame(i(), patternType()); }}
              >
                {d.label}
              </button>
            )}
          </For>
        </div>
        <div class="seg" role="group" aria-label="反転パターン">
          <For each={PATTERN_LABELS}>
            {(p) => (
              <button
                type="button"
                data-pattern={p.id}
                aria-pressed={patternType() === p.id ? "true" : "false"}
                onClick={() => { if (patternType() !== p.id) newGame(diffIdx(), p.id); }}
              >
                {p.label}
              </button>
            )}
          </For>
        </div>
        <button class="btn btn--primary" type="button" onClick={() => newGame(diffIdx(), patternType())}>
          新しいパズル
        </button>
        <button class="btn" type="button" data-action="hint" onClick={showHint}>
          ヒント
        </button>
      </div>

      <Show when={patternType() === "random"}>
        <p class="settings-note">ランダムパターン: 押すマスごとに反転する範囲が違います。マスに触れると反転範囲が表示されます。</p>
      </Show>

      <section class="stats" aria-label="記録">
        <div class="stat"><div class="label">手数</div><div class="value">{moves()}</div></div>
        <div class="stat"><div class="label">点灯中</div><div class="value">{litCount(cells())} / {diff().size * diff().size}</div></div>
        <div class="stat"><div class="label">最短</div><div class="value">{minMoves()} 手</div></div>
        <div class="stat"><div class="label">ベスト</div><div class="value">{best() == null ? "―" : best() + " 手"}</div></div>
      </section>

      <Show when={solved()}>
        <div class="game-banner">
          <div>
            <div class="msg">クリア！ {moves()} 手で全消灯しました。</div>
            <div class="sub">
              {moves() === minMoves()
                ? "最短手数でのクリアです！"
                : "最短は " + minMoves() + " 手でした。記録はこのブラウザに保存されます。"}
            </div>
          </div>
          <div class="spacer" />
          <button class="btn btn--primary" type="button" onClick={() => newGame(diffIdx(), patternType())}>
            次のパズル
          </button>
        </div>
      </Show>

      <div class="board-frame">
        <div
          class="lo-board"
          style={{ "grid-template-columns": "repeat(" + diff().size + ", 1fr)" }}
          onPointerLeave={() => setHoverIdx(null)}
        >
          <For each={cells()}>
            {(on, i) => (
              <button
                type="button"
                class={["lo-cell", {
                  on,
                  preview: previewSet()?.has(i()) ?? false,
                  hint: hintIdx() === i(),
                }]}
                aria-label={"ライト " + (i() + 1)}
                aria-pressed={on ? "true" : "false"}
                onPointerEnter={() => setHoverIdx(i())}
                onPointerDown={() => setHoverIdx(i())}
                onClick={() => press(i())}
              />
            )}
          </For>
        </div>
      </div>

      <details class="panel">
        <summary>遊び方 <span class="chev">▼</span></summary>
        <div class="body">
          <p>ライトを押すと、そのライトと上下左右のライトが点灯／消灯反転します。すべてのライトを消せばクリアです。</p>
          <p>反転パターン「ランダム」では、押すマスごとに反転する範囲がランダムな形になります。マスに触れると、そのマスが反転させる範囲がプレビュー表示されます。</p>
          <p>「最短」は、このパズルを解くのに必要な最小の手数です。パズルは最小手数が難易度の目安に収まるよう作られているため、必ず解けます。「ヒント」を押すと、最短の手順のうち最初に押すべきマスが光ります。</p>
        </div>
      </details>
    </main>
  );
}
