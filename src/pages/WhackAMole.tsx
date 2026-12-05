// モグラたたき ゲーム画面（ルート: /whackamole）
// ロジック（難易度・穴選び・得点）は src/games/whackamole.ts。時間管理はここ。
import { createSignal, For, Show, onCleanup } from "solid-js";
import { url } from "../link.js";
import {
  WM_DIFFICULTIES, HIT_POINTS, nextSpawnDelay, pickHole,
} from "../games/whackamole.js";
import { loadRecord, saveRecord } from "../games/records.js";

type Phase = "ready" | "playing" | "done";

export default function WhackAMole() {
  const [diffIdx, setDiffIdx] = createSignal(1); // ふつう
  const diff = () => WM_DIFFICULTIES[diffIdx()];
  const [phase, setPhase] = createSignal<Phase>("ready");
  const [moles, setMoles] = createSignal<Map<number, number>>(new Map());
  const [score, setScore] = createSignal(0);
  const [hits, setHits] = createSignal(0);
  const [misses, setMisses] = createSignal(0);
  const [remain, setRemain] = createSignal(WM_DIFFICULTIES[1].durationSec);
  const [bests, setBests] = createSignal<Record<string, number>>(
    loadRecord<Record<string, number>>("whackamole", "best", {})
  );
  const best = () => bests()[diff().id];
  let timer: ReturnType<typeof setInterval> | undefined;
  let endAt = 0;
  let nextSpawnAt = 0;

  function stopTimer(): void {
    if (timer !== undefined) {
      clearInterval(timer);
      timer = undefined;
    }
  }
  onCleanup(stopTimer);

  function finish(): void {
    stopTimer();
    setMoles(new Map());
    setRemain(0);
    setPhase("done");
    const id = diff().id;
    const prev = bests()[id];
    if (prev == null || score() > prev) {
      const all = { ...bests(), [id]: score() };
      setBests(all);
      saveRecord("whackamole", "best", all);
    }
  }

  function tick(): void {
    const now = Date.now();
    if (now >= endAt) {
      finish();
      return;
    }
    setRemain(Math.ceil((endAt - now) / 1000));
    const d = diff();
    const cur = new Map(moles());
    let changed = false;
    // 期限切れはミス
    for (const [hole, until] of cur) {
      if (until <= now) {
        cur.delete(hole);
        setMisses(misses() + 1);
        changed = true;
      }
    }
    // 出現
    if (now >= nextSpawnAt && cur.size < d.maxConcurrent) {
      const hole = pickHole(new Set(cur.keys()), d.holes);
      if (hole >= 0) {
        cur.set(hole, now + d.upMs);
        changed = true;
      }
      nextSpawnAt = now + nextSpawnDelay(d);
    }
    if (changed) setMoles(cur);
  }

  function start(idx: number): void {
    stopTimer();
    setDiffIdx(idx);
    const d = WM_DIFFICULTIES[idx];
    setScore(0);
    setHits(0);
    setMisses(0);
    setMoles(new Map());
    setRemain(d.durationSec);
    setPhase("playing");
    const now = Date.now();
    endAt = now + d.durationSec * 1000;
    nextSpawnAt = now + 250;
    timer = setInterval(tick, 100);
  }

  function selectDiff(idx: number): void {
    if (phase() === "playing") return;
    setDiffIdx(idx);
    setRemain(WM_DIFFICULTIES[idx].durationSec);
    setPhase("ready");
  }

  function whack(hole: number): void {
    if (phase() !== "playing") return;
    const cur = moles();
    if (!cur.has(hole)) return;
    const next = new Map(cur);
    next.delete(hole);
    setMoles(next);
    setHits(hits() + 1);
    setScore(score() + HIT_POINTS);
  }

  return (
    <main class="page">
      <header class="game-head">
        <h1>モグラたたき</h1>
        <p>顔を出したモグラを、引っ込む前にタップする反射ゲーム</p>
      </header>

      <nav class="toolbar" aria-label="画面移動">
        <a class="btn btn--ghost" href={url("/")}>← ハブ</a>
      </nav>

      <div class="toolbar">
        <div class="seg" role="group" aria-label="難易度">
          <For each={WM_DIFFICULTIES}>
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
        <div class="stat"><div class="label">スコア</div><div class="value">{score()}</div></div>
        <div class="stat"><div class="label">残り時間</div><div class="value">{remain()} 秒</div></div>
        <div class="stat"><div class="label">ヒット / ミス</div><div class="value">{hits()} / {misses()}</div></div>
        <div class="stat"><div class="label">ベスト</div><div class="value">{best() == null ? "―" : best()}</div></div>
      </section>

      <Show when={phase() === "done"}>
        <div class="game-banner">
          <div>
            <div class="msg">終了！ スコア {score()}（ヒット {hits()}、ミス {misses()}）でした。</div>
            <div class="sub">記録はこのブラウザに保存されます。</div>
          </div>
          <div class="spacer" />
          <button class="btn btn--primary" type="button" onClick={() => start(diffIdx())}>
            もう一度
          </button>
        </div>
      </Show>
      <Show when={phase() === "ready"}>
        <div class="game-banner">
          <div>
            <div class="msg">スタートを押すとモグラが出てきます。{diff().durationSec}秒間で何点取れるか挑戦しましょう。</div>
            <div class="sub">1ヒット {HIT_POINTS} 点。引っ込む前にタップ！</div>
          </div>
        </div>
      </Show>

      <div class="board-frame">
        <div
          class="wm-board"
          style={{ "grid-template-columns": "repeat(" + diff().cols + ", 1fr)" }}
        >
          <For each={Array.from({ length: diff().holes }, (_, i) => i)}>
            {(i) => (
              <button
                type="button"
                class={["wm-hole", { up: moles().has(i) }]}
                aria-label={moles().has(i) ? "モグラ！" : "穴 " + (i + 1)}
                onClick={() => whack(i)}
                onPointerDown={() => whack(i)}
              >
                <span class="wm-mound" />
                {moles().has(i) ? (
                  <span class="wm-mole">
                    <span class="wm-eye left" />
                    <span class="wm-eye right" />
                    <span class="wm-nose" />
                  </span>
                ) : null}
              </button>
            )}
          </For>
        </div>
      </div>

      <details class="panel">
        <summary>遊び方 <span class="chev">▼</span></summary>
        <div class="body">
          <p>モグラが顔を出したら、引っ込む前にタップしてください。1ヒット {HIT_POINTS} 点です。逃がすとミスとして数えます。</p>
          <p>難易度で制限時間・出現速度・穴の数が変わります。タップでもクリックでも遊べます。</p>
        </div>
      </details>
    </main>
  );
}
