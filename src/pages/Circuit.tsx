// Circuit ゲーム画面（ルート: /circuit）
// タイルをタップで90°回転させ、電源から全タイルに通電し、
// 余った端子が無ければクリア。ロジックは src/games/circuit.ts。
// 表示: 点灯は3段階（末端の丸ライト＝はっきり発光／通電した線＝薄く／
// 未通電＝無発光）。線の光は形状によらず .wire に統一する。電源マスは発光しない。
import { createSignal, createMemo, For, Show, onCleanup } from "solid-js";
import { url } from "../link.js";
import {
  CIRCUIT_DIFFICULTIES, CIRCUIT_MODES, CIRCUIT_RULES, circuitRuleStatsKey, createPuzzle,
  evaluate, emptySizeStats, tapRotationKeyframes, lockTileCount, minMovesToSolve,
  timeLimitSeconds, moveLimitFor, isTimeUp, isMovesExceeded, DEFAULT_CIRCUIT_OPTIONS,
} from "../games/circuit.js";
import type { CircuitPuzzle, CircuitStats, CircuitRuleId, CircuitOptions } from "../games/circuit.js";
import { loadRecord, saveRecord } from "../games/records.js";

const EDGE: Record<number, [number, number]> = { 0: [50, 2], 1: [98, 50], 2: [50, 98], 3: [2, 50] };

/* タイル1枚のSVG文字列（回転0の向きで描き、回転はCSS transformで表す。
   元実装と同じく文字列で組み立て、innerHTML で差し込む）。
   線は形状・状態によらず .wire ただ1種類だけ。太さ・色・光り方は
   games.css の .wire 単一ルールで決まる（属性での個別指定はしない）。
   ライトタイルの表示: 末端（端子1つ）は中心の丸マーカー（.light-dot）が点灯する。
   L字・T字など端子2つ以上のライトは、点灯したときにだけ他の通電線と
   同じ色づきで現れる。未通電時の線は、ライトかどうかで色・濃さを一切
   変えない（初期状態で色が違うマスがあると、通電と誤認されるため）。
   以前は未点灯判別用に太いパス（.light-shape 13px）や色違いの線
   （.wire--light）を試したが、いずれも廃止した。
   配線はタイルごとに必ず1本の path で描く。「中心→各端子」のセグメントを
   別々の path 要素で描くと、半透明ストロークが中心で重なり、濃い点・
   膨らみに見える（T字・十字で顕著）ため、全端子を中心経由で結ぶ単一の
   path にまとめる。単一 path 内のストロークは1つの図形として描かれるので
   重なりによる濃淡ムラが出ない */
function tileSvgString(mask: number, isSource: boolean, isLight: boolean): string {
  const dirs: number[] = [];
  for (let d = 0; d < 4; d++) if (mask & (1 << d)) dirs.push(d);
  const isCorner =
    dirs.length === 2 &&
    ((dirs[0] + 1) % 4 === dirs[1] || (dirs[1] + 1) % 4 === dirs[0]);
  const wireClass = "wire";
  let paths = "";
  if (dirs.length === 1) {
    /* 末端タイル: 中心から端子側の縁へ1本。丸（ライト）は中心に描く */
    const p = EDGE[dirs[0]];
    paths =
      '<path class="' + wireClass + '" d="M50 50 L' + p[0] + " " + p[1] + '"/>';
  } else if (isCorner) {
    /* L字: 端子→中心→端子のポリラインで描き、角は丸めず直角にする
       （以前は Q カーブで角に丸みを付けていた）。角の立ち方は
       games.css の .wire の stroke-linejoin: miter で決まる */
    const p1 = EDGE[dirs[0]], p2 = EDGE[dirs[1]];
    paths =
      '<path class="' + wireClass + '" d="M' + p1[0] + " " + p1[1] + " L50 50 L" + p2[0] + " " + p2[1] + '"/>';
  } else if (dirs.length === 2) {
    /* 直線: 中心を通る1本の線 */
    const p1 = EDGE[dirs[0]], p2 = EDGE[dirs[1]];
    paths =
      '<path class="' + wireClass + '" d="M' + p1[0] + " " + p1[1] + " L50 50 L" + p2[0] + " " + p2[1] + '"/>';
  } else {
    /* T字・十字: 全端子を中心経由で結ぶ単一パス。中心へ戻るセグメントが
       重なるが、同一 path 内なのでストロークは合体して描かれ、中心だけ
       濃くなることはない */
    let d = "M50 50";
    dirs.forEach((dir) => {
      const p = EDGE[dir];
      d += " L" + p[0] + " " + p[1] + " L50 50";
    });
    paths = '<path class="' + wireClass + '" d="' + d + '"/>';
    /* 中心の丸（node）は置かない。盤面で丸が残るのは末端ライトの
       .light-dot（中心）だけ */
  }
  if (isLight && dirs.length <= 1) {
    paths += '<circle class="light-dot" cx="50" cy="50" r="11"/>';
  }
  if (isSource) {
    /* 電源マスも丸は使わない。四角い枠（.core-frame）＋四角い地（.core-box）に
       稲妻グリフを重ねて電源と分かるようにする */
    paths +=
      '<rect class="core-frame" x="29" y="29" width="42" height="42" rx="11"/>' +
      '<rect class="core-box" x="36" y="36" width="28" height="28" rx="7"/>' +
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

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
}

export default function Circuit() {
  const [diffIdx, setDiffIdx] = createSignal(1); // ふつう 7×7
  const [modeIdx, setModeIdx] = createSignal(0); // 通常
  const [ruleIdx, setRuleIdx] = createSignal(0); // 通常ルール
  const size = () => CIRCUIT_DIFFICULTIES[diffIdx()].size;
  const wrap = () => CIRCUIT_MODES[modeIdx()].wrap;
  const rule = (): CircuitRuleId => CIRCUIT_RULES[ruleIdx()].id;
  const [options, setOptions] = createSignal<CircuitOptions>(
    { ...DEFAULT_CIRCUIT_OPTIONS, ...loadRecord<CircuitOptions>("circuit", "options", DEFAULT_CIRCUIT_OPTIONS) }
  );
  const initialPuzzle = createPuzzle(size(), Math.random, false, {
    ltLights: options().ltLights,
    randomStart: options().randomStart,
  });
  const [puzzle, setPuzzle] = createSignal<CircuitPuzzle>(initialPuzzle);
  const [initialMinMoves, setInitialMinMoves] = createSignal(minMovesToSolve(initialPuzzle));
  const [moves, setMoves] = createSignal(0);
  const [elapsed, setElapsed] = createSignal(0); // 経過秒
  const [failed, setFailed] = createSignal<null | "time" | "moves">(null);
  const [stats, setStats] = createSignal<CircuitStats>(
    loadRecord<CircuitStats>("circuit", "stats", {})
  );
  let startAt = Date.now();
  const ev = createMemo(() => evaluate(size(), puzzle(), wrap()));
  const statsKey = () => circuitRuleStatsKey(size(), wrap(), rule());
  const sizeStats = () => stats()[statsKey()] ?? emptySizeStats();
  const moveLimit = () => (rule() === "moves" ? moveLimitFor(initialMinMoves()) : null);
  const timeLimit = () => (rule() === "time" ? timeLimitSeconds(size()) : null);
  const showTimeStat = () => options().showTimer || rule() === "time";

  /* タイマー: 500ms ごとに経過秒を更新する。タイムアタックでは
     制限到達で失敗にする（判定にはローカル値を使う） */
  const timerId = setInterval(() => {
    if (ev().solved || failed()) return;
    const sec = Math.floor((Date.now() - startAt) / 1000);
    setElapsed(sec);
    const limit = timeLimit();
    if (limit != null && isTimeUp(sec, limit)) setFailed("time");
  }, 500);
  onCleanup(() => clearInterval(timerId));

  function recordPlayFor(sz: number, w: boolean, r: CircuitRuleId): void {
    const key = circuitRuleStatsKey(sz, w, r);
    const all = { ...stats() };
    const s = { ...(all[key] ?? emptySizeStats()) };
    s.plays += 1;
    all[key] = s;
    setStats(all);
    saveRecord("circuit", "stats", all);
  }
  recordPlayFor(size(), wrap(), rule()); // 初回パズル分

  /* 使用するオプションは引数で明示的に受け取る。signal を set した直後に
     get すると古い値が返ることがあるため、呼び出し側が「この生成で使う値」を
     確定させて渡す（オプション切り替え時の即時反映で実際に踏んだ不具合） */
  function regenerate(diffIndex: number, modeIndex: number, ruleIndex: number, opts: CircuitOptions): void {
    const sz = CIRCUIT_DIFFICULTIES[diffIndex].size;
    const w = CIRCUIT_MODES[modeIndex].wrap;
    const r = CIRCUIT_RULES[ruleIndex].id;
    const next = createPuzzle(sz, Math.random, w, {
      lockCount: r === "lock" ? lockTileCount(sz) : 0,
      ltLights: opts.ltLights,
      randomStart: opts.randomStart,
    });
    const mm = minMovesToSolve(next);
    setPuzzle(next);
    setInitialMinMoves(mm);
    setMoves(0);
    setElapsed(0);
    setFailed(null);
    startAt = Date.now();
    recordPlayFor(sz, w, r);
  }

  function newPuzzle(idx: number): void {
    setDiffIdx(idx);
    regenerate(idx, modeIdx(), ruleIdx(), options());
  }

  function changeMode(idx: number): void {
    setModeIdx(idx);
    regenerate(diffIdx(), idx, ruleIdx(), options());
  }

  function changeRule(idx: number): void {
    setRuleIdx(idx);
    regenerate(diffIdx(), modeIdx(), idx, options());
  }

  function updateOption(patch: Partial<CircuitOptions>): void {
    const next = { ...options(), ...patch };
    setOptions(next);
    saveRecord("circuit", "options", next);
  }

  /* 生成に効くオプション（L字・T字ライト／スタート位置）は、切り替えた
     時点で現在の盤面には反映されないため、そのままでは「効いていない」
     ように見える。切り替えと同時に新しいパズルを生成して即時反映する。
     生成に使う値は signal の読み戻しに頼らず、確定した next を直接渡す */
  function updateGenerationOption(patch: Partial<CircuitOptions>): void {
    const next = { ...options(), ...patch };
    setOptions(next);
    saveRecord("circuit", "options", next);
    regenerate(diffIdx(), modeIdx(), ruleIdx(), next);
  }

  function rotateTile(i: number, e: MouseEvent): void {
    if (ev().solved || failed()) return;
    const p = puzzle();
    if (p.locked?.[i]) return; // ロックタイルは回転不可
    const inner = (e.currentTarget as HTMLElement).querySelector<HTMLElement>(".circuit-tile-inner");
    if (inner && options().animateRotation) animateRotation(inner, p.rot[i]);
    const rot = p.rot.slice();
    rot[i] = (rot[i] + 1) % 4;
    const next: CircuitPuzzle = { ...p, rot };
    setPuzzle(next);
    const m = moves() + 1;
    setMoves(m);
    if (evaluate(size(), next, wrap()).solved) {
      const sec = Math.floor((Date.now() - startAt) / 1000);
      setElapsed(sec);
      const key = statsKey();
      const all = { ...stats() };
      const s = { ...(all[key] ?? emptySizeStats()) };
      s.clears += 1;
      /* ベスト: タイムアタックはクリアタイム（秒）、他ルールは手数 */
      const value = rule() === "time" ? sec : m;
      if (s.best == null || value < s.best) s.best = value;
      all[key] = s;
      setStats(all);
      saveRecord("circuit", "stats", all);
    } else if (rule() === "moves") {
      const limit = moveLimit();
      if (limit != null && isMovesExceeded(m, limit)) setFailed("moves");
    }
  }

  const bestText = () => {
    const b = sizeStats().best;
    if (b == null) return "―";
    return rule() === "time" ? formatTime(b) : b + " 手";
  };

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
        タイルをタップすると90°回転します。電源（オレンジの四角）から電気が届いたタイルのライトが点灯します。全タイルに通電し、余った端子が無い状態にそろえればクリアです。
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
        <button class="btn btn--primary" type="button" onClick={() => newPuzzle(diffIdx())}>
          新しいパズル
        </button>
      </div>
      <p class="settings-note">モード・ルール・表示などの設定は下の「オプション」パネルにあります。</p>

      <Show when={wrap()}>
        <p class="settings-note">
          ラップモード: 盤面の上下左右の縁が繋がっています。右端の端子は左端のタイルと、上の端子は下のタイルと接続します。
        </p>
      </Show>
      <Show when={rule() === "time"}>
        <p class="settings-note">
          タイムアタック: 制限時間 {formatTime(timeLimitSeconds(size()))} 以内にクリアしてください。残り時間は下のステータスに表示されます。
        </p>
      </Show>
      <Show when={rule() === "moves"}>
        <p class="settings-note">
          手数制限: このパズルの上限は {moveLimit()} 手です（最短手数 {initialMinMoves()} 手＋余裕分）。残り手数は下のステータスに表示されます。
        </p>
      </Show>
      <Show when={rule() === "lock"}>
        <p class="settings-note">
          ロックタイル: 鍵マークのタイルは正解の向きで固定され、回転できません。
        </p>
      </Show>

      <section class="stats cols-4" aria-label="記録">
        <div class="stat">
          <div class="label">{rule() === "moves" ? "手数（残り " + Math.max(0, (moveLimit() ?? 0) - moves()) + "）" : "手数"}</div>
          <div class="value">{rule() === "moves" ? moves() + " / " + moveLimit() : moves()}</div>
        </div>
        <div class="stat"><div class="label">通電</div><div class="value">{ev().poweredCount} / {size() * size()}</div></div>
        <div class="stat"><div class="label">ベスト</div><div class="value">{bestText()}</div></div>
        <Show
          when={showTimeStat()}
          fallback={<div class="stat"><div class="label">クリア</div><div class="value">{sizeStats().clears} 回</div></div>}
        >
          <div class="stat">
            <div class="label">{rule() === "time" ? "残り時間" : "時間"}</div>
            <div class="value">{rule() === "time" ? formatTime(Math.max(0, (timeLimit() ?? 0) - elapsed())) : formatTime(elapsed())}</div>
          </div>
        </Show>
      </section>

      <p class="circuit-progress" aria-label="ライト点灯数">
        {ev().litLights} / {ev().totalLights} lit
      </p>

      <div class="board-frame">
        <div
          class={["circuit-board", { "circuit-board--wrap": wrap() }]}
          style={{ "grid-template-columns": "repeat(" + size() + ", 1fr)" }}
        >
          <For each={Array.from({ length: size() * size() }, (_, i) => i)}>
            {(i) => (
              <button
                type="button"
                class={[
                  "circuit-tile",
                  {
                    on: ev().powered[i],
                    lit: !!(puzzle().lights?.[i] && ev().powered[i]),
                    locked: !!puzzle().locked?.[i],
                  },
                ]}
                aria-label={"タイル " + (i + 1) + (puzzle().locked?.[i] ? "（ロック）" : "")}
                onClick={(e) => rotateTile(i, e)}
              >
                <span
                  class="circuit-tile-inner"
                  style={{ transform: "rotate(" + puzzle().rot[i] * 90 + "deg)" }}
                  innerHTML={tileSvgString(puzzle().base[i], puzzle().source === i, !!puzzle().lights?.[i])}
                />
                <Show when={puzzle().locked?.[i]}>
                  <span class="circuit-lock" aria-hidden="true">
                    <svg viewBox="0 0 24 24" width="100%" height="100%">
                      <path d="M7 10V8a5 5 0 0 1 10 0v2h1a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1h1zm2 0h6V8a3 3 0 1 0-6 0v2z" />
                    </svg>
                  </span>
                </Show>
              </button>
            )}
          </For>
        </div>
      </div>

      <Show when={failed()}>
        <div class="game-banner circuit-fail">
          <div>
            <div class="msg">{failed() === "time" ? "時間切れです" : "手数オーバーです"}</div>
            <div class="sub">{failed() === "time" ? "制限時間内にクリアできませんでした。" : "上限の手数を超えました。"}もう一度挑戦できます。</div>
          </div>
          <div class="spacer" />
          <button class="btn btn--primary" type="button" onClick={() => newPuzzle(diffIdx())}>
            リトライ
          </button>
        </div>
      </Show>

      <Show when={ev().solved}>
        <div class="game-banner">
          <div>
            <div class="msg">クリア！ {moves()} 手・{formatTime(elapsed())} で全配線に通電しました。</div>
            <div class="sub">記録はこのブラウザに保存されます。</div>
          </div>
          <div class="spacer" />
          <button class="btn btn--primary" type="button" onClick={() => newPuzzle(diffIdx())}>
            次のパズル
          </button>
        </div>
      </Show>

      <details class="panel">
        <summary>オプション <span class="chev">▼</span></summary>
        <div class="body">
          <div class="setting setting--stack">
            <div class="meta">
              <div class="name">モード</div>
              <div class="desc">ラップでは盤面の上下左右の縁が繋がります。切り替えると新しいパズルが始まります。</div>
            </div>
            <div class="seg seg--panel" role="group" aria-label="モード">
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
          </div>
          <div class="setting setting--stack">
            <div class="meta">
              <div class="name">ルール</div>
              <div class="desc">制限付きの遊び方を選べます。切り替えると新しいパズルが始まります。記録はルールごとに別々に残ります。</div>
            </div>
            <div class="seg seg--panel" role="group" aria-label="ルール">
              <For each={CIRCUIT_RULES}>
                {(r, i) => (
                  <button
                    type="button"
                    data-rule={r.id}
                    aria-pressed={ruleIdx() === i() ? "true" : "false"}
                    onClick={() => { if (ruleIdx() !== i()) changeRule(i()); }}
                  >
                    {r.label}
                  </button>
                )}
              </For>
            </div>
          </div>
          <div class="setting">
            <div class="meta">
              <div class="name">タイマー表示</div>
              <div class="desc">経過時間をステータスに表示します（タイムアタックでは常に表示）。</div>
            </div>
            <label class="switch">
              <input
                type="checkbox"
                aria-label="タイマー表示"
                checked={options().showTimer}
                onChange={(e) => updateOption({ showTimer: e.currentTarget.checked })}
              />
            </label>
          </div>
          <div class="setting">
            <div class="meta">
              <div class="name">L字・T字ライト</div>
              <div class="desc">ON にすると角（L字）や分岐（T字）のタイルにもライトが付きます。OFF では末端の丸ライトのみになります。切り替えると新しいパズルが始まります。</div>
            </div>
            <label class="switch">
              <input
                type="checkbox"
                aria-label="L字・T字ライト"
                checked={options().ltLights}
                onChange={(e) => updateGenerationOption({ ltLights: e.currentTarget.checked })}
              />
            </label>
          </div>
          <div class="setting">
            <div class="meta">
              <div class="name">スタート位置をランダムに</div>
              <div class="desc">ON にすると電源が盤面中央ではなくランダムなマスになります（通常モードのみ）。切り替えると新しいパズルが始まります。</div>
            </div>
            <label class="switch">
              <input
                type="checkbox"
                aria-label="スタート位置をランダムに"
                checked={options().randomStart}
                onChange={(e) => updateGenerationOption({ randomStart: e.currentTarget.checked })}
              />
            </label>
          </div>
          <div class="setting">
            <div class="meta">
              <div class="name">回転アニメーション</div>
              <div class="desc">OFF にするとタイルがアニメーションなしで即座に回転します。</div>
            </div>
            <label class="switch">
              <input
                type="checkbox"
                aria-label="回転アニメーション"
                checked={options().animateRotation}
                onChange={(e) => updateOption({ animateRotation: e.currentTarget.checked })}
              />
            </label>
          </div>
        </div>
      </details>

      <details class="panel">
        <summary>遊び方 <span class="chev">▼</span></summary>
        <div class="body">
          <p>タイルをタップするたびに、時計回りに90°回転します。</p>
          <p>配線同士が正しく向き合うと電気が流れ、通電した線は薄く光ります（線の太さ・光り方は全ての形で共通です）。末端のライト（丸）ははっきり発光します。オプションの「L字・T字ライト」が ON のときは角や分岐のタイルもライトとして数えられますが、丸マーカーは付かず、見た目では末端のライトと区別できません。</p>
          <p>全タイルが通電し、どこにも余った端子が無ければクリアです。</p>
          <p>パズルは必ず解ける形で生成されます。</p>
          <p>ラップモードでは盤面の上下左右の縁が繋がり、端の端子は反対側のタイルと接続します。記録はモードごとに別々に残ります。</p>
          <p>ルールは通常・タイムアタック・手数制限・ロックタイルから選べます。記録はルールごとに別々に残ります。</p>
        </div>
      </details>
    </main>
  );
}
