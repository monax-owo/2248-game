// ローマ字タイピング ゲーム画面（ルート: /typing）
// ロジック（単語・スコア計算）は src/games/typing.ts。時間管理と入力はここ。
import { createSignal, For, Show, onCleanup } from "solid-js";
import { url } from "../link.js";
import {
  TP_DIFFICULTIES, wordsFor, pickWord, calcWpm, calcAccuracy,
} from "../games/typing.js";
import type { TpWord } from "../games/typing.js";
import { loadRecord, saveRecord } from "../games/records.js";

type Phase = "ready" | "playing" | "done";
const KEY_ROWS = ["qwertyuiop", "asdfghjkl", "zxcvbnm"];

export default function Typing() {
  const [diffIdx, setDiffIdx] = createSignal(0); // かんたん
  const diff = () => TP_DIFFICULTIES[diffIdx()];
  const [phase, setPhase] = createSignal<Phase>("ready");
  const [queue, setQueue] = createSignal<TpWord[]>([]);
  const [typed, setTyped] = createSignal(0);
  const [correct, setCorrect] = createSignal(0);
  const [total, setTotal] = createSignal(0);
  const [wordsDone, setWordsDone] = createSignal(0);
  const [remain, setRemain] = createSignal(TP_DIFFICULTIES[0].durationSec);
  const [flashMiss, setFlashMiss] = createSignal(false);
  const [bests, setBests] = createSignal<Record<string, number>>(
    loadRecord<Record<string, number>>("typing", "best", {})
  );
  const word = () => queue()[0];
  const best = () => bests()[diff().id];
  const accuracy = () => calcAccuracy(correct(), total());
  let timer: ReturnType<typeof setInterval> | undefined;
  let endAt = 0;

  function stopTimer(): void {
    if (timer !== undefined) {
      clearInterval(timer);
      timer = undefined;
    }
  }
  onCleanup(stopTimer);

  function refill(q: TpWord[]): TpWord[] {
    const list = wordsFor(diff());
    const out = q.slice();
    while (out.length < 4) out.push(pickWord(list, out[out.length - 1]));
    return out;
  }

  function finish(): void {
    stopTimer();
    setRemain(0);
    setPhase("done");
    const wpm = calcWpm(correct(), diff().durationSec);
    const id = diff().id;
    const prev = bests()[id];
    if (prev == null || wpm > prev) {
      const all = { ...bests(), [id]: wpm };
      setBests(all);
      saveRecord("typing", "best", all);
    }
  }

  function start(idx: number): void {
    stopTimer();
    setDiffIdx(idx);
    setCorrect(0);
    setTotal(0);
    setWordsDone(0);
    setTyped(0);
    setRemain(TP_DIFFICULTIES[idx].durationSec);
    setQueue(refill([]));
    setPhase("playing");
    endAt = Date.now() + TP_DIFFICULTIES[idx].durationSec * 1000;
    timer = setInterval(() => {
      const left = Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
      setRemain(left);
      if (left <= 0) finish();
    }, 200);
  }

  function selectDiff(idx: number): void {
    if (phase() === "playing") return;
    setDiffIdx(idx);
    setRemain(TP_DIFFICULTIES[idx].durationSec);
    setPhase("ready");
  }

  function inputKey(ch: string): void {
    if (phase() !== "playing") return;
    const w = word();
    if (!w) return;
    setTotal(total() + 1);
    if (ch === w.romaji[typed()]) {
      setCorrect(correct() + 1);
      const t = typed() + 1;
      if (t >= w.romaji.length) {
        setWordsDone(wordsDone() + 1);
        setTyped(0);
        setQueue(refill(queue().slice(1)));
      } else {
        setTyped(t);
      }
    } else {
      setFlashMiss(true);
      setTimeout(() => setFlashMiss(false), 150);
    }
  }

  function onKey(e: KeyboardEvent): void {
    if (phase() !== "playing") return;
    if (/^[a-zA-Z]$/.test(e.key)) {
      e.preventDefault();
      inputKey(e.key.toLowerCase());
    }
  }
  window.addEventListener("keydown", onKey);
  onCleanup(() => window.removeEventListener("keydown", onKey));

  return (
    <main class="page">
      <header class="game-head">
        <h1>ローマ字タイピング</h1>
        <p>表示された単語をローマ字で打つ。速さと正確さを競う</p>
      </header>

      <nav class="toolbar" aria-label="画面移動">
        <a class="btn btn--ghost" href={url("/")}>← ハブ</a>
      </nav>

      <div class="toolbar">
        <div class="seg" role="group" aria-label="難易度">
          <For each={TP_DIFFICULTIES}>
            {(d, i) => (
              <button
                type="button"
                data-diff={i()}
                aria-pressed={diffIdx() === i() ? "true" : "false"}
                disabled={phase() === "playing"}
                onClick={() => selectDiff(i())}
              >
                {d.label}
              </button>
            )}
          </For>
        </div>
        <button class="btn btn--primary" type="button" onClick={() => start(diffIdx())}>
          {phase() === "playing" ? "最初から" : "スタート"}
        </button>
      </div>

      <section class="stats" aria-label="記録">
        <div class="stat"><div class="label">残り時間</div><div class="value">{remain()} 秒</div></div>
        <div class="stat"><div class="label">打った単語</div><div class="value">{wordsDone()} 語</div></div>
        <div class="stat"><div class="label">正確率</div><div class="value">{accuracy()}%</div></div>
        <div class="stat"><div class="label">ベストWPM</div><div class="value">{best() == null ? "―" : best()}</div></div>
      </section>

      <Show when={phase() === "done"}>
        <div class="game-banner">
          <div>
            <div class="msg">
              終了！ WPM {calcWpm(correct(), diff().durationSec)}、正確率 {accuracy()}%、
              {wordsDone()} 語（正打 {correct()} / ミス {total() - correct()}）でした。
            </div>
            <div class="sub">記録はこのブラウザに保存されます。</div>
          </div>
          <div class="spacer" />
          <button class="btn btn--primary" type="button" onClick={() => start(diffIdx())}>
            もう一度
          </button>
        </div>
      </Show>

      <div class="board-frame">
        <div class={["tp-stage", { miss: flashMiss() }]}>
          <Show when={phase() === "playing" && word()} fallback={
            <p class="tp-idle">
              {phase() === "done"
                ? "おつかれさまでした。もう一度ボタンかスタートで再挑戦できます。"
                : "スタートを押すと単語が出ます。キーボードでも画面のキーでも打てます。"}
            </p>
          }>
            <div class="tp-ja">{word()!.ja}</div>
            <div class="tp-romaji" aria-label={word()!.romaji}>
              <For each={word()!.romaji.split("")}>
                {(ch, i) => (
                  <span class={[
                    "tp-ch",
                    {
                      done: i() < typed(),
                      current: i() === typed(),
                    },
                  ]}>{ch}</span>
                )}
              </For>
            </div>
            <div class="tp-next">
              つぎ: {queue().slice(1).map((w) => w.romaji).join("　")}
            </div>
          </Show>
        </div>
      </div>

      <div class="tp-keys" role="group" aria-label="画面キーボード">
        <For each={KEY_ROWS}>
          {(row) => (
            <div class="tp-row">
              <For each={row.split("")}>
                {(ch) => (
                  <button
                    type="button"
                    class="tp-key"
                    data-key={ch}
                    onClick={() => inputKey(ch)}
                  >
                    {ch}
                  </button>
                )}
              </For>
            </div>
          )}
        </For>
      </div>

      <details class="panel">
        <summary>遊び方 <span class="chev">▼</span></summary>
        <div class="body">
          <p>単語のローマ字を左から順に打ちます。正しいキーを打つと進み、打ち終わると次の単語に移ります。間違えたキーはミスとして正確率に響きますが、進みはしません。</p>
          <p>WPM は「1分あたり何語分の速さか」の目安で、正打キー数 ÷ 5 ÷ 時間（分）で計算します。難易度で単語の長さと制限時間が変わります。</p>
        </div>
      </details>
    </main>
  );
}
