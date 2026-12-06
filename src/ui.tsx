// 描画ブリッジ（Solid 版）
// engine / input から呼ばれる命令的 API（buildBoard / renderTiles / …）は
// 旧 ui.ts と同じシグネチャのまま、モジュールレベルの signal への書き込み
// として実装する。実際の DOM 描画は購読側のコンポーネント（Tile 等）が行う。
// ゲーム状態そのものは state.ts のモジュールレベルで保持されるため、
// 画面遷移でコンポーネントが破棄されても盤面は保持される。
import { createSignal, createMemo, For, Repeat } from "solid-js";
import { settings, state, boardEl, wrapEl, polylineEl, persistSettings } from "./state.js";
import type { AnimInfo, ChainPoint, SettingDef, SettingOption, SettingValue } from "./state.js";
import { valueOf, resultExpFor, chainSum, newGame } from "./engine.js";
import { tileCenter, invalidateMetrics } from "./geometry.js";
import { dragging, pointerPos, initInput } from "./input.js";

/* ==========================================================
   描画用の signal（コンポーネントが購読する読み取り専用ビュー）
   ========================================================== */
export interface TileFrame { grid: number[][]; anim: AnimInfo | null; }
const frameSig = createSignal<TileFrame>({ grid: [], anim: null });
export const frame = frameSig[0];
const setFrame = frameSig[1];

const chainSig = createSignal<ChainPoint[]>([]);
export const chainView = chainSig[0];
const setChainView = chainSig[1];

export interface StatsView { score: string; best: string; max: string; undoDisabled: boolean; undoLabel: string; }
const statsSig = createSignal<StatsView>({ score: "0", best: "0", max: "0", undoDisabled: true, undoLabel: "↩ 1手戻す" });
export const statsView = statsSig[0];
const setStatsView = statsSig[1];

export interface OverlayView { show: boolean; title: string; text: string; canContinue: boolean; }
const overlaySig = createSignal<OverlayView>({ show: false, title: "", text: "", canContinue: false });
export const overlayView = overlaySig[0];
const setOverlayView = overlaySig[1];

export interface PreviewView { show: boolean; num: string; }
const previewSig = createSignal<PreviewView>({ show: false, num: "0" });
export const previewView = previewSig[0];
const setPreviewView = previewSig[1];

function snapshotGrid(): number[][] {
  return state.grid.map(function (row) { return row.slice(); });
}

/* ==========================================================
   COMPONENT: Tile / Board（購読側の描画）
   旧 renderTiles が DOM に書いていた内容（data-* 属性・クラス・
   LED本数・数字）を、指数と frame/chain の signal から導出する。
   ========================================================== */
function Tile(props: { exp: number; r: number; c: number }) {
  const chainIdx = createMemo(function () {
    return chainView().findIndex(function (p) { return p.r === props.r && p.c === props.c; });
  });
  const isLast = createMemo(function () {
    return chainIdx() >= 0 && chainIdx() === chainView().length - 1;
  });
  const isSpawn = createMemo(function () {
    const a = frame().anim;
    return !!(a && a.spawn && a.spawn[props.r + "," + props.c]);
  });
  const isMerged = createMemo(function () {
    const a = frame().anim;
    return !!(a && a.mergedAt && a.mergedAt.r === props.r && a.mergedAt.c === props.c);
  });
  // 発光⑤ パルスリング: 合体時に同心リングを広げる（高位ほど多い）
  const ringCount = createMemo(function () {
    if (!isMerged()) return 0;
    if (!(settings.theme === "neon" && settings.neonPulse && settings.animation)) return 0;
    return props.exp <= 4 ? 1 : props.exp <= 8 ? 2 : 3;
  });
  const filled = function () { return props.exp > 0; };
  return (
    <div
      class={["tile", {
        filled: filled(),
        "in-chain": chainIdx() >= 0,
        "is-last": isLast(),
        spawn: isSpawn(),
        merged: isMerged(),
      }]}
      data-r={props.r}
      data-c={props.c}
      data-exp={filled() ? String((props.exp - 1) % 12 + 1) : undefined}
      data-pattern={filled() ? String((props.exp - 1) % 4) : undefined}
      data-digits={filled() ? String(String(valueOf(props.exp)).length) : undefined}
      data-tier={filled() ? String(props.exp <= 4 ? 1 : props.exp <= 8 ? 2 : 3) : undefined}
      data-cstage={filled() ? String((props.exp - 1) % 4 + 1) : undefined}
    >
      <span class="num">{filled() ? valueOf(props.exp) : ""}</span>
      <div class="fx-corners" />
      <div class="leds">
        <Repeat count={filled() ? Math.min(props.exp, 12) : 0}>
          {function () { return <i />; }}
        </Repeat>
      </div>
      <For each={Array.from({ length: ringCount() }, function (_, i) { return i; })}>
        {function (d) {
          return <div class="pulse-ring" style={{ "animation-delay": (d * 110) + "ms" }} />;
        }}
      </For>
    </div>
  );
}

export function BoardTiles() {
  return (
    <For each={frame().grid} keyed={false}>
      {function (row, r) {
        return (
          <For each={row()} keyed={false}>
            {function (exp, c) {
              return <Tile exp={exp()} r={r} c={c} />;
            }}
          </For>
        );
      }}
    </For>
  );
}

/* ==========================================================
   engine / input から呼ばれる命令的 API（旧 ui.ts と同じ役割）
   ========================================================== */
export function buildBoard(): void {
  invalidateMetrics();
  setFrame({ grid: snapshotGrid(), anim: null });
}

export function renderTiles(anim: AnimInfo | null): void {
  setFrame({ grid: snapshotGrid(), anim: anim });
}

export function renderStats(): void {
  var max = 0;
  state.grid.forEach(function (row) {
    row.forEach(function (e) { if (e > max) max = e; });
  });
  setStatsView({
    score: state.score.toLocaleString(),
    best: state.best.toLocaleString(),
    max: max ? valueOf(max).toLocaleString() : "0",
    undoDisabled: state.history.length === 0 || state.undoLeft === 0,
    undoLabel: settings.undoLimit === -1
      ? "↩ 1手戻す"
      : "↩ 1手戻す（残り" + Math.max(state.undoLeft, 0) + "）",
  });
}

export function drawChainLine(): void {
  // ゲーム画面がマウントされていない間（設定画面で新規ゲーム等）は引く先がない
  if (!polylineEl || !wrapEl) return;
  if (state.chain.length === 0) {
    polylineEl.setAttribute("points", "");
    return;
  }
  var pts = state.chain.map(function (p) {
    var ctr = tileCenter(p.r, p.c);
    return ctr.x + "," + ctr.y;
  });
  if (dragging && pointerPos) {
    var wrapRect = wrapEl.getBoundingClientRect();
    pts.push((pointerPos.x - wrapRect.left) + "," + (pointerPos.y - wrapRect.top));
  }
  polylineEl.setAttribute("points", pts.length > 1 ? pts.join(" ") : "");
}

export function inChain(r: number, c: number): number {
  for (var i = 0; i < state.chain.length; i++) {
    if (state.chain[i].r === r && state.chain[i].c === c) return i;
  }
  return -1;
}

export function updateChainUI(): void {
  // タイルのハイライトと合計プレビューは signal 経由でコンポーネントが描く
  setChainView(state.chain.slice());
  // 接続ライン（判定と同じ幾何換算で引く）
  drawChainLine();
  // 合計プレビュー
  if (state.chain.length >= 2) {
    var res = valueOf(resultExpFor(chainSum(state.chain)));
    setPreviewView({ show: true, num: res.toLocaleString() });
  } else {
    setPreviewView(function (prev) { return { show: false, num: prev.num }; });
  }
}

/* ==========================================================
   COMPONENT: Overlay
   ========================================================== */
export function showOverlay(title: string, text: string, canContinue: boolean): void {
  setOverlayView({ show: true, title: title, text: text, canContinue: canContinue });
}
export function hideOverlay(): void {
  setOverlayView(function (prev) { return { show: false, title: prev.title, text: prev.text, canContinue: prev.canContinue }; });
}

/* ==========================================================
   COMPONENT: Settings（設定画面が使うヘルパーと変更時の反映）
   ========================================================== */
export function optionLabel(s: SettingDef, opt: SettingOption): string {
  return (opt && typeof opt === "object") ? opt.label : String(opt);
}
export function optionValue(opt: SettingOption): SettingValue {
  return (opt && typeof opt === "object") ? opt.value : opt;
}

export function applyTheme(): void {
  // テーマ切替はルート要素（html）の data-theme 属性ひとつで決まる
  document.documentElement.dataset.theme = settings.theme;
}

/* ネオン発光パターンのオン／オフをルート要素のクラスへ反映（CSS側で出し分ける） */
export function applyFxClasses(): void {
  var b = document.documentElement;
  b.classList.toggle("fx-tube", !!settings.neonTube);
  b.classList.toggle("fx-numglow", !!settings.neonNumGlow);
  b.classList.toggle("fx-led", !!settings.neonLed);
  b.classList.toggle("fx-corner", !!settings.neonCorner);
  b.classList.toggle("fx-pulse", !!settings.neonPulse);
}

export function onSettingChanged(s: SettingDef): void {
  persistSettings();
  if (s.key === "theme") {
    applyTheme();
    renderTiles(null);
    // 凡例は CSS パレット変数で描かれるため再構築は不要
  }
  if (s.key === "animation") {
    document.documentElement.classList.toggle("no-anim", !settings.animation);
  }
  if (s.key === "pattern") {
    document.documentElement.classList.toggle("no-pattern", !settings.pattern);
  }
  if (s.key.indexOf("neon") === 0) {
    applyFxClasses();
  }
  if (s.key === "undoLimit") {
    state.undoLeft = settings.undoLimit;
    renderStats();
  }
  // appliesImmediately 以外は次回新規ゲームで反映（UI上の注記どおり）
}

/* ==========================================================
   ゲーム画面のマウント処理
   盤面要素は画面ごとに作り直されるため、要素が差し替わっていたら
   入力リスナーを付け直す。ゲーム状態はモジュール側に保持されるので、
   既存の盤面があれば新規ゲームにせずそのまま描き直す。
   ========================================================== */
let inputBoundEl: HTMLElement | null = null;
export function mountGame(): void {
  if (inputBoundEl !== boardEl) {
    initInput();
    inputBoundEl = boardEl;
  }
  applyTheme();
  applyFxClasses();
  if (state.grid.length === 0) {
    newGame();
  } else {
    buildBoard();
    renderTiles(null);
    renderStats();
    updateChainUI();
  }
}
