// ハノイの塔 ゲーム画面（ルート: /hanoi）
// 棒をタップして円盤を持ち上げ、置きたい棒をタップする2段階操作。
// ロジックは src/games/hanoi.ts。
import { createSignal, For, Show } from "solid-js";
import { url } from "../link.js";
import {
  HN_DIFFICULTIES, createGame, canMove, move, minMoves, isSolved, topDisk,
} from "../games/hanoi.js";
import type { Pegs } from "../games/hanoi.js";
import { loadRecord, saveRecord } from "../games/records.js";

const DISK_CLASSES = ["hn-d1", "hn-d2", "hn-d3", "hn-d4", "hn-d5"];

export default function Hanoi() {
  const [diffIdx, setDiffIdx] = createSignal(0);
  const diff = () => HN_DIFFICULTIES[diffIdx()];
  const [pegs, setPegs] = createSignal<Pegs>(createGame(3));
  const [selected, setSelected] = createSignal<number | null>(null);
  const [moves, setMoves] = createSignal(0);
  const [message, setMessage] = createSignal("");
  const [bests, setBests] = createSignal<Record<string, number>>(
    loadRecord<Record<string, number>>("hanoi", "best", {})
  );

  const solved = () => isSolved(pegs(), diff().disks);
  const best = () => bests()[diff().id];

  function newGame(idx: number): void {
    setDiffIdx(idx);
    setPegs(createGame(HN_DIFFICULTIES[idx].disks));
    setSelected(null);
    setMoves(0);
    setMessage("");
  }

  function tapPeg(peg: number): void {
    if (solved()) return;
    const sel = selected();
    if (sel == null) {
      if (topDisk(pegs(), peg) == null) return;
      setSelected(peg);
      setMessage("");
      return;
    }
    if (sel === peg) { setSelected(null); return; }
    if (!canMove(pegs(), sel, peg)) {
      setMessage("そこには置けません（大きい円盤は小さい円盤の上に置けません）。");
      setSelected(null);
      return;
    }
    const next = move(pegs(), sel, peg)!;
    setPegs(next);
    setSelected(null);
    setMessage("");
    const m = moves() + 1;
    setMoves(m);
    if (isSolved(next, diff().disks)) {
      const id = diff().id;
      if (best() == null || m < best()!) {
        const all = { ...bests(), [id]: m };
        setBests(all);
        saveRecord("hanoi", "best", all);
      }
    }
  }

  return (
    <main class="page">
      <header class="game-head">
        <h1>ハノイの塔</h1>
        <p>円盤を全部、別の棒へ移す。大きい円盤は小さい円盤の上に置けない</p>
      </header>

      <nav class="toolbar" aria-label="画面移動">
        <a class="btn btn--ghost" href={url("/")}>← ハブ</a>
      </nav>

      <div class="toolbar">
        <div class="seg" role="group" aria-label="難易度（円盤の枚数）">
          <For each={HN_DIFFICULTIES}>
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
        <div class="stat"><div class="label">手数</div><div class="value">{moves()}</div></div>
        <div class="stat"><div class="label">最短手数</div><div class="value">{minMoves(diff().disks)} 手</div></div>
        <div class="stat"><div class="label">ベスト</div><div class="value">{best() == null ? "―" : best() + " 手"}</div></div>
      </section>

      <Show when={message()}>
        <p class="rv-message" role="status">{message()}</p>
      </Show>

      <Show when={solved()}>
        <div class="game-banner">
          <div>
            <div class="msg">
              クリア！ {moves()} 手で移し替えました
              {moves() === minMoves(diff().disks) ? "（最短手数です！）" : "（最短は " + minMoves(diff().disks) + " 手）"}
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
        <div class="hn-board">
          <For each={pegs()}>
            {(peg, pi) => (
              <button
                type="button"
                class={["hn-peg", { selected: selected() === pi() }]}
                data-peg={pi()}
                aria-label={"棒 " + (pi() + 1) + (selected() === pi() ? "（持ち上げ中）" : "")}
                aria-pressed={selected() === pi() ? "true" : "false"}
                onClick={() => tapPeg(pi())}
              >
                <span class="hn-pole" />
                <span class="hn-disks">
                  <For each={peg.slice().reverse()}>
                    {(disk) => (
                      <span
                        class={"hn-disk " + DISK_CLASSES[diff().disks - disk]}
                        style={{ width: 30 + (disk / diff().disks) * 65 + "%" }}
                      >
                        {disk}
                      </span>
                    )}
                  </For>
                </span>
                <span class="hn-base" />
              </button>
            )}
          </For>
        </div>
      </div>

      <details class="panel">
        <summary>遊び方 <span class="chev">▼</span></summary>
        <div class="body">
          <p>棒をタップすると一番上の円盤を持ち上げ、もう一度別の棒をタップすると置きます。同じ棒をタップすると持ち上げをやめます。</p>
          <p>一度に動かせるのは1枚だけで、大きい円盤の上に小さい円盤しか置けません。全部の円盤を真ん中か右の棒へ移せばクリアです。</p>
        </div>
      </details>
    </main>
  );
}
