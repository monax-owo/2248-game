// ラッシュアワー ゲーム画面（ルート: /rushhour）
// 車をタップして選び、光ったマスをタップするとそこまでスライドする。
// ロジックと内蔵レイアウトは src/games/rushhour.ts。
import { createSignal, For, Show } from "solid-js";
import { url } from "../link.js";
import {
  RH_DIFFICULTIES, RH_SIZE, RH_EXIT_ROW, createState, slideRange, slide,
  isSolved,
} from "../games/rushhour.js";
import type { RhState } from "../games/rushhour.js";
import { loadRecord, saveRecord } from "../games/records.js";

interface RhRecords {
  cleared: Record<string, boolean>;
  best: Record<string, number>;
}

const CAR_CLASSES = ["rh-c0", "rh-c1", "rh-c2", "rh-c3", "rh-c4", "rh-c5"];

export default function RushHour() {
  const [diffIdx, setDiffIdx] = createSignal(0);
  const [layoutIdx, setLayoutIdx] = createSignal(0);
  const diff = () => RH_DIFFICULTIES[diffIdx()];
  const layout = () => diff().layouts[layoutIdx()];
  const [state, setState] = createSignal<RhState>(createState(RH_DIFFICULTIES[0].layouts[0]));
  const [selected, setSelected] = createSignal<number | null>(null);
  const [message, setMessage] = createSignal("");
  const [records, setRecords] = createSignal<RhRecords>(
    loadRecord<RhRecords>("rushhour", "records", { cleared: {}, best: {} })
  );

  const solved = () => isSolved(state().vehicles);
  const key = () => diff().id + "/" + layoutIdx();
  const best = () => records().best[key()];

  function isUnlocked(dIdx: number, lIdx: number): boolean {
    if (lIdx === 0) return true;
    return !!records().cleared[RH_DIFFICULTIES[dIdx].id + "/" + (lIdx - 1)];
  }

  function start(dIdx: number, lIdx: number): void {
    setDiffIdx(dIdx);
    setLayoutIdx(lIdx);
    setState(createState(RH_DIFFICULTIES[dIdx].layouts[lIdx]));
    setSelected(null);
    setMessage("");
  }

  function apply(vehicles: RhState["vehicles"]): void {
    const moves = state().moves + 1;
    setState({ vehicles, moves });
    if (isSolved(vehicles)) {
      const k = key();
      const rec = records();
      const newBest = rec.best[k] == null || moves < rec.best[k] ? moves : rec.best[k];
      const all: RhRecords = {
        cleared: { ...rec.cleared, [k]: true },
        best: { ...rec.best, [k]: newBest },
      };
      setRecords(all);
      saveRecord("rushhour", "records", all);
    }
  }

  /** 選択中の車がスライドで到達できる軸座標の範囲（セル単位） */
  function reachableSpan(): { from: number; to: number } | null {
    const sel = selected();
    if (sel == null) return null;
    const v = state().vehicles[sel];
    const range = slideRange(state().vehicles, sel);
    return { from: range.min, to: range.max + v.len - 1 };
  }

  function onVehicle(idx: number): void {
    if (solved()) return;
    setSelected(selected() === idx ? null : idx);
    setMessage("");
  }

  function onCell(x: number, y: number): void {
    if (solved()) return;
    const sel = selected();
    if (sel == null) return;
    const v = state().vehicles[sel];
    const range = slideRange(state().vehicles, sel);
    const axis = v.dir === "h" ? x : y;
    const cross = v.dir === "h" ? y : x;
    const vCross = v.dir === "h" ? v.y : v.x;
    if (cross !== vCross) return;
    const origin = v.dir === "h" ? v.x : v.y;
    let newOrigin: number;
    if (axis >= origin + v.len) newOrigin = Math.min(axis - v.len + 1, range.max);
    else if (axis < origin) newOrigin = Math.max(axis, range.min);
    else return; // 車自身のセル
    const next = slide(state().vehicles, sel, newOrigin);
    if (next) apply(next);
  }

  function step(dirSign: 1 | -1): void {
    const sel = selected();
    if (sel == null || solved()) return;
    const v = state().vehicles[sel];
    const origin = v.dir === "h" ? v.x : v.y;
    const next = slide(state().vehicles, sel, origin + dirSign);
    if (next) apply(next);
    else setMessage("その方向には動けません。");
  }

  const selVehicle = () => {
    const sel = selected();
    return sel == null ? null : state().vehicles[sel];
  };

  return (
    <main class="page">
      <header class="game-head">
        <h1>ラッシュアワー</h1>
        <p>車を前後にスライドさせて、赤い車を右の出口から出す</p>
      </header>

      <nav class="toolbar" aria-label="画面移動">
        <a class="btn btn--ghost" href={url("/")}>← ハブ</a>
      </nav>

      <div class="toolbar">
        <div class="seg" role="group" aria-label="難易度">
          <For each={RH_DIFFICULTIES}>
            {(d, i) => (
              <button
                type="button"
                data-diff={i()}
                aria-pressed={diffIdx() === i() ? "true" : "false"}
                onClick={() => { if (diffIdx() !== i()) start(i(), 0); }}
              >
                {d.label}（最短 {Math.min(...d.layouts.map((l) => l.optimal))}〜{Math.max(...d.layouts.map((l) => l.optimal))} 手）
              </button>
            )}
          </For>
        </div>
        <button class="btn btn--primary" type="button" onClick={() => start(diffIdx(), layoutIdx())}>
          最初から
        </button>
      </div>

      <div class="toolbar">
        <div class="seg" role="group" aria-label="問題">
          <For each={diff().layouts}>
            {(l, i) => (
              <button
                type="button"
                data-layout={i()}
                disabled={!isUnlocked(diffIdx(), i())}
                aria-pressed={layoutIdx() === i() ? "true" : "false"}
                onClick={() => { if (layoutIdx() !== i()) start(diffIdx(), i()); }}
              >
                {l.name}
                {records().cleared[diff().id + "/" + i()] ? " ✓" : ""}
                {!isUnlocked(diffIdx(), i()) ? "（ロック中）" : ""}
              </button>
            )}
          </For>
        </div>
      </div>

      <section class="stats cols-4" aria-label="記録">
        <div class="stat"><div class="label">手数</div><div class="value">{state().moves}</div></div>
        <div class="stat"><div class="label">最短手数</div><div class="value">{layout().optimal} 手</div></div>
        <div class="stat"><div class="label">ベスト</div><div class="value">{best() == null ? "―" : best() + " 手"}</div></div>
        <div class="stat">
          <div class="label">クリア済み</div>
          <div class="value">
            {Object.keys(records().cleared).length} / {RH_DIFFICULTIES.reduce((n, d) => n + d.layouts.length, 0)}
          </div>
        </div>
      </section>

      <Show when={message()}>
        <p class="rv-message" role="status">{message()}</p>
      </Show>

      <Show when={solved()}>
        <div class="game-banner">
          <div>
            <div class="msg">
              クリア！ {state().moves} 手で脱出しました
              {state().moves === layout().optimal ? "（最短手数です！）" : ""}
            </div>
            <div class="sub">次の問題が解放されました。記録はこのブラウザに保存されます。</div>
          </div>
          <div class="spacer" />
          <Show when={layoutIdx() + 1 < diff().layouts.length}>
            <button class="btn btn--primary" type="button" onClick={() => start(diffIdx(), layoutIdx() + 1)}>
              次の問題へ
            </button>
          </Show>
        </div>
      </Show>

      <div class="board-frame">
        <div class="rh-board">
          <For each={Array.from({ length: RH_SIZE * RH_SIZE })}>
            {(_, i) => {
              const x = () => i() % RH_SIZE;
              const y = () => Math.floor(i() / RH_SIZE);
              const highlighted = () => {
                const span = reachableSpan();
                const v = selVehicle();
                if (!span || !v) return false;
                const axis = v.dir === "h" ? x() : y();
                const cross = v.dir === "h" ? y() : x();
                const vCross = v.dir === "h" ? v.y : v.x;
                if (cross !== vCross) return false;
                const origin = v.dir === "h" ? v.x : v.y;
                return axis >= span.from && axis <= span.to && !(axis >= origin && axis < origin + v.len);
              };
              return (
                <button
                  type="button"
                  class={"rh-cell" + (highlighted() ? " reach" : "") + (y() === RH_EXIT_ROW && x() === RH_SIZE - 1 ? " exit" : "")}
                  aria-label={"マス " + (x() + 1) + "," + (y() + 1)}
                  onClick={() => onCell(x(), y())}
                />
              );
            }}
          </For>
          <span class="rh-exitmark" aria-hidden="true">出口</span>
          <For each={state().vehicles}>
            {(v, idx) => (
              <button
                type="button"
                class={
                  "rh-car " + (v.target ? "target" : CAR_CLASSES[idx() % CAR_CLASSES.length]) +
                  (selected() === idx() ? " sel" : "")
                }
                style={{
                  left: `calc(${v.x} * (100% / 6) + 2px)`,
                  top: `calc(${v.y} * (100% / 6) + 2px)`,
                  width: `calc(${v.dir === "h" ? v.len : 1} * (100% / 6) - 4px)`,
                  height: `calc(${v.dir === "v" ? v.len : 1} * (100% / 6) - 4px)`,
                }}
                aria-label={v.target ? "赤い車" : "車 " + (idx() + 1)}
                aria-pressed={selected() === idx() ? "true" : "false"}
                onClick={() => onVehicle(idx())}
              >
                <span class="rh-carbody">{v.target ? "★" : ""}</span>
              </button>
            )}
          </For>
        </div>
      </div>

      <Show when={selVehicle()}>
        <div class="toolbar rh-stepbar">
          <span>選択中の車を動かす:</span>
          <button class="btn" type="button" onClick={() => step(-1)}>
            {selVehicle()!.dir === "h" ? "◀ 左へ" : "▲ 上へ"}
          </button>
          <button class="btn" type="button" onClick={() => step(1)}>
            {selVehicle()!.dir === "h" ? "右へ ▶" : "下へ ▼"}
          </button>
        </div>
      </Show>

      <details class="panel">
        <summary>遊び方 <span class="chev">▼</span></summary>
        <div class="body">
          <p>車をタップして選ぶと、スライドできる範囲のマスが光ります。光ったマスをタップすると、そこまで車が滑ります。下のボタンで1マスずつ動かすこともできます。</p>
          <p>車は向きに沿って前後にしか動けません。赤い車（★）を右端の出口まで出せばクリアです。問題をクリアすると次の問題が解放されます。</p>
          <p>難易度は最短手数の目安で分かれています。かんたんは4〜6手、ふつうは10〜12手、むずかしいは19〜21手が最短です。</p>
        </div>
      </details>
    </main>
  );
}
