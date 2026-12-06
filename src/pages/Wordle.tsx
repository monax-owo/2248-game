// ワードル風 単語当て ゲーム画面（ルート: /wordle）
// ロジックは src/games/wordle.ts。物理キーボードと画面キーボードの両対応。
import { createSignal, For, Show, onCleanup } from "solid-js";
import { url } from "../link.js";
import {
  WD_DIFFICULTIES, WD_MAX_GUESSES, evaluateGuess, isValidGuess,
  pickAnswer, mergeKeyState, isWin,
} from "../games/wordle.js";
import type { WdMark } from "../games/wordle.js";
import { loadRecord, saveRecord } from "../games/records.js";

type Phase = "playing" | "won" | "lost";
interface WdBest { plays: number; wins: number; bestGuesses: number | null }

const KEY_ROWS = ["qwertyuiop", "asdfghjkl", "zxcvbnm"];
const MARK_SYMBOL: Record<WdMark, string> = { correct: "✓", present: "◇", absent: "×" };

export default function Wordle() {
  const [diffIdx, setDiffIdx] = createSignal(1);
  const diff = () => WD_DIFFICULTIES[diffIdx()];
  const len = () => diff().len;
  const [answer, setAnswer] = createSignal(pickAnswer(WD_DIFFICULTIES[1].len));
  const [guesses, setGuesses] = createSignal<string[]>([]);
  const [marks, setMarks] = createSignal<WdMark[][]>([]);
  const [current, setCurrent] = createSignal("");
  const [keyState, setKeyState] = createSignal<Map<string, WdMark>>(new Map());
  const [phase, setPhase] = createSignal<Phase>("playing");
  const [message, setMessage] = createSignal("");
  const [records, setRecords] = createSignal<Record<string, WdBest>>(
    loadRecord<Record<string, WdBest>>("wordle", "best", {})
  );
  const rec = () => records()[diff().id];

  function start(idx: number): void {
    setDiffIdx(idx);
    setAnswer(pickAnswer(WD_DIFFICULTIES[idx].len));
    setGuesses([]);
    setMarks([]);
    setCurrent("");
    setKeyState(new Map());
    setPhase("playing");
    setMessage("");
  }

  function finish(won: boolean, used: number): void {
    const id = diff().id;
    const prev = records()[id] ?? { plays: 0, wins: 0, bestGuesses: null };
    const next: WdBest = {
      plays: prev.plays + 1,
      wins: prev.wins + (won ? 1 : 0),
      bestGuesses: won
        ? (prev.bestGuesses == null ? used : Math.min(prev.bestGuesses, used))
        : prev.bestGuesses,
    };
    const all = { ...records(), [id]: next };
    setRecords(all);
    saveRecord("wordle", "best", all);
  }

  function inputKey(k: string): void {
    if (phase() !== "playing") return;
    if (k === "enter") {
      submit();
      return;
    }
    if (k === "back") {
      setCurrent(current().slice(0, -1));
      setMessage("");
      return;
    }
    if (/^[a-z]$/.test(k) && current().length < len()) {
      setCurrent(current() + k);
      setMessage("");
    }
  }

  function submit(): void {
    const word = current();
    if (word.length < len()) {
      setMessage("文字数が足りません");
      return;
    }
    if (!isValidGuess(word)) {
      setMessage("リストにない単語です");
      return;
    }
    const m = evaluateGuess(answer(), word);
    const nextGuesses = [...guesses(), word];
    setGuesses(nextGuesses);
    setMarks([...marks(), m]);
    setKeyState(mergeKeyState(keyState(), word, m));
    setCurrent("");
    if (isWin(m)) {
      setPhase("won");
      finish(true, nextGuesses.length);
    } else if (nextGuesses.length >= WD_MAX_GUESSES) {
      setPhase("lost");
      finish(false, nextGuesses.length);
    }
  }

  const onKey = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === "Enter") inputKey("enter");
    else if (e.key === "Backspace") inputKey("back");
    else if (/^[a-zA-Z]$/.test(e.key)) inputKey(e.key.toLowerCase());
  };
  window.addEventListener("keydown", onKey);
  onCleanup(() => window.removeEventListener("keydown", onKey));

  const cellMark = (row: number, col: number): WdMark | undefined => marks()[row]?.[col];
  const cellChar = (row: number, col: number): string => {
    if (row < guesses().length) return guesses()[row][col] ?? "";
    if (row === guesses().length) return current()[col] ?? "";
    return "";
  };

  return (
    <main class="page">
      <header class="game-head">
        <h1>ワードル</h1>
        <p>隠れた英単語を6回までの推測で当てるゲーム。色と記号でヒントが出ます</p>
      </header>

      <nav class="toolbar" aria-label="画面移動">
        <a class="btn btn--ghost" href={url("/")}>← ハブ</a>
      </nav>

      <div class="toolbar">
        <div class="seg" role="group" aria-label="難易度">
          <For each={WD_DIFFICULTIES}>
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
          新しい単語
        </button>
      </div>

      <section class="stats" aria-label="記録">
        <div class="stat"><div class="label">推測</div><div class="value">{guesses().length} / {WD_MAX_GUESSES}</div></div>
        <div class="stat"><div class="label">プレイ</div><div class="value">{rec()?.plays ?? 0} 回</div></div>
        <div class="stat"><div class="label">勝利</div><div class="value">{rec()?.wins ?? 0} 回</div></div>
        <div class="stat"><div class="label">最少推測</div><div class="value">{rec()?.bestGuesses == null ? "―" : rec()!.bestGuesses + " 回"}</div></div>
      </section>

      <Show when={phase() === "won"}>
        <div class="game-banner">
          <div>
            <div class="msg">正解！ 「{answer().toUpperCase()}」を {guesses().length} 回で当てました。</div>
            <div class="sub">記録はこのブラウザに保存されます。</div>
          </div>
          <div class="spacer" />
          <button class="btn btn--primary" type="button" onClick={() => start(diffIdx())}>もう一度</button>
        </div>
      </Show>
      <Show when={phase() === "lost"}>
        <div class="game-banner">
          <div>
            <div class="msg">残念、正解は「{answer().toUpperCase()}」でした。</div>
            <div class="sub">ヒントの色と記号を頼りに、次は当てましょう。</div>
          </div>
          <div class="spacer" />
          <button class="btn btn--primary" type="button" onClick={() => start(diffIdx())}>もう一度</button>
        </div>
      </Show>
      <Show when={message() !== ""}>
        <p class="wd-message" role="status">{message()}</p>
      </Show>

      <div class="board-frame">
        <div class="wd-board" style={{ "grid-template-columns": "repeat(" + len() + ", 1fr)" }}>
          <For each={Array.from({ length: WD_MAX_GUESSES }, (_, r) => r)}>
            {(r) => (
              <For each={Array.from({ length: len() }, (_, c) => c)}>
                {(c) => {
                  const m = () => cellMark(r, c);
                  return (
                    <div
                      class={["wd-cell", m() ? "is-" + m() : ""]}
                      aria-label={cellChar(r, c) + (m() ? " " + m() : "")}
                    >
                      <span class="wd-char">{cellChar(r, c).toUpperCase()}</span>
                      <Show when={m()}>
                        <span class="wd-mark">{MARK_SYMBOL[m()!]}</span>
                      </Show>
                    </div>
                  );
                }}
              </For>
            )}
          </For>
        </div>
      </div>

      <div class="wd-keyboard" aria-label="画面キーボード">
        <For each={KEY_ROWS}>
          {(row, ri) => (
            <div class="wd-krow">
              <Show when={ri() === 2}>
                <button type="button" class="wd-key wide" onClick={() => inputKey("enter")}>決定</button>
              </Show>
              <For each={row.split("")}>
                {(ch) => (
                  <button
                    type="button"
                    class={["wd-key", keyState().get(ch) ? "is-" + keyState().get(ch) : ""]}
                    onClick={() => inputKey(ch)}
                  >
                    {ch.toUpperCase()}
                  </button>
                )}
              </For>
              <Show when={ri() === 2}>
                <button type="button" class="wd-key wide" onClick={() => inputKey("back")}>⌫</button>
              </Show>
            </div>
          )}
        </For>
      </div>

      <details class="panel">
        <summary>遊び方 <span class="chev">▼</span></summary>
        <div class="body">
          <p>隠れた英単語を入力し、「決定」で判定します。最大6回まで推測できます。</p>
          <p>✓（緑）は「文字も位置も正解」、◇（黄）は「文字は含まれるが位置が違う」、×（灰）は「含まれない」を表します。色だけでなく記号でも分かるようにしています。</p>
          <p>難易度で単語の文字数（4 / 5 / 6）が変わります。推測できるのは内蔵リストにある単語だけです。</p>
        </div>
      </details>
    </main>
  );
}
