// ペグソリティア ゲーム画面（ルート: /pegsolitaire）
// ロジックは src/games/pegsolitaire.ts。
import { createSignal, For, Show } from "solid-js";
import { url } from "../link.js";
import {
  PS_SIZE, PS_DIFFICULTIES, CENTER,
  isValidCell, legalMoves, applyMove, countPegs, hasMoves,
  standardBoard, generate,
} from "../games/pegsolitaire.js";
import type { PsMove } from "../games/pegsolitaire.js";
import { loadRecord, saveRecord } from "../games/records.js";

export default function PegSolitaire() {
  const [diffIdx, setDiffIdx] = createSignal(1); // ふつう
  const diff = () => PS_DIFFICULTIES[diffIdx()];
  const [cells, setCells] = createSignal<boolean[]>([]);
  const [initial, setInitial] = createSignal<boolean[]>([]);
  const [moves, setMoves] = createSignal(0);
  const [selected, setSelected] = createSignal(-1);
  const [bests, setBests] = createSignal<Record<string, number>>(
    loadRecord<Record<string, number>>("pegsolitaire", "best", {})
  );
  const remaining = () => countPegs(cells());
  const finished = () => cells().length > 0 && !hasMoves(cells());
  const cleared = () => remaining() === 1;
  const best = () => bests()[diff().id];
  const targets = () => {
    const s = selected();
    if (s < 0) return new Map<number, PsMove>();
    const map = new Map<number, PsMove>();
    for (const m of legalMoves(cells())) if (m.from === s) map.set(m.to, m);
    return map;
  };

  function setup(state: boolean[]): void {
    setCells(state);
    setInitial(state);
    setMoves(0);
    setSelected(-1);
  }

  function newGame(idx: number): void {
    setDiffIdx(idx);
    const d = PS_DIFFICULTIES[idx];
    setup(d.pegs == null ? standardBoard() : generate(d.pegs).state);
  }
  newGame(1);

  function recordIfFinished(state: boolean[]): void {
    if (hasMoves(state)) return;
    const id = diff().id;
    const left = countPegs(state);
    const prev = bests()[id];
    if (prev == null || left < prev) {
      const all = { ...bests(), [id]: left };
      setBests(all);
      saveRecord("pegsolitaire", "best", all);
    }
  }

  function tap(i: number): void {
    if (finished() || !isValidCell(i)) return;
    const t = targets();
    if (t.has(i)) {
      const next = applyMove(cells(), t.get(i)!);
      setCells(next);
      setMoves(moves() + 1);
      setSelected(-1);
      recordIfFinished(next);
      return;
    }
    if (cells()[i]) {
      // 動けるペグだけ選択できる
      setSelected(legalMoves(cells()).some((m) => m.from === i) ? i : -1);
    } else {
      setSelected(-1);
    }
  }

  return (
    <main class="page">
      <header class="game-head">
        <h1>ペグソリティア</h1>
        <p>ペグを跳び越えて取り除き、最後の1個を目指す</p>
      </header>

      <nav class="toolbar" aria-label="画面移動">
        <a class="btn btn--ghost" href={url("/")}>← ハブ</a>
      </nav>

      <div class="toolbar">
        <div class="seg" role="group" aria-label="難易度">
          <For each={PS_DIFFICULTIES}>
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
          新しい配置
        </button>
        <button class="btn" type="button" onClick={() => setup(initial())}>
          最初から
        </button>
      </div>

      <section class="stats" aria-label="記録">
        <div class="stat"><div class="label">残りペグ</div><div class="value">{remaining()} 個</div></div>
        <div class="stat"><div class="label">手数</div><div class="value">{moves()}</div></div>
        <div class="stat"><div class="label">ベスト（最少残り）</div><div class="value">{best() == null ? "―" : best() + " 個"}</div></div>
      </section>

      <Show when={finished()}>
        <div class="game-banner">
          <div>
            <div class="msg">
              {cleared()
                ? (cells()[CENTER] ? "完璧！ 最後の1個が中央に残りました。" : "クリア！ 最後の1個までたどり着きました。")
                : "手詰まりです。あと " + remaining() + " 個残りました。"}
            </div>
            <div class="sub">記録はこのブラウザに保存されます。</div>
          </div>
          <div class="spacer" />
          <button class="btn btn--primary" type="button" onClick={() => newGame(diffIdx())}>
            もう一度
          </button>
        </div>
      </Show>

      <div class="board-frame">
        <div class="ps-board">
          <For each={Array.from({ length: PS_SIZE * PS_SIZE }, (_, i) => i)}>
            {(i) => (
              <button
                type="button"
                class={[
                  "ps-cell",
                  {
                    invalid: !isValidCell(i),
                    peg: isValidCell(i) && cells()[i],
                    selected: selected() === i,
                    target: targets().has(i),
                  },
                ]}
                aria-label={
                  !isValidCell(i) ? undefined
                  : cells()[i] ? "ペグ " + (i + 1)
                  : "空きマス " + (i + 1)
                }
                aria-hidden={!isValidCell(i) ? "true" : undefined}
                tabindex={isValidCell(i) ? 0 : -1}
                onClick={() => tap(i)}
              >
                {isValidCell(i) && cells()[i] ? <span class="ps-peg" /> : null}
                {isValidCell(i) && !cells()[i] ? <span class="ps-hole" /> : null}
              </button>
            )}
          </For>
        </div>
      </div>

      <details class="panel">
        <summary>遊び方 <span class="chev">▼</span></summary>
        <div class="body">
          <p>ペグをタップして選び、光った着地先をタップすると、隣のペグを跳び越えて移動し、跳び越えたペグが取り除かれます。</p>
          <p>動けるペグがなくなったら終了です。最後の1個まで減らせればクリア、中央に残せれば完璧です。</p>
          <p>かんたん・ふつうの配置は必ず解ける方法で生成されています。むずかしいは古典的な英国盤面（全面配置・中央空き）です。</p>
        </div>
      </details>
    </main>
  );
}
