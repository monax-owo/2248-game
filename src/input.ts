// ドラッグ（なぞり）入力処理（元コードから逐語移植）
import { state, boardEl } from "./state.js";
import { tileFromPoint, chainCandidateFromPoint, isNearTileCenter } from "./geometry.js";
import { canExtend, commitChain } from "./engine.js";
import { updateChainUI, drawChainLine, inChain } from "./ui.js";
import { beep } from "./audio.js";

/* ドラッグ中の指の位置（クライアント座標）。軌跡の末端を指に追随させる */
export let pointerPos: { x: number; y: number } | null = null;

export let dragging = false;
function processDragPoint(x: number, y: number): void {
  pointerPos = { x: x, y: y };
  var chain = state.chain;
  // 1つ前に戻ったらチェーンを巻き戻す。
  // 判定は「直前タイルの中心から半ピッチ以内に戻ったか」で行う。
  // 延長が方向ベースで末尾セル内にいる段階でも発火するため、セル所属や
  // 方向候補で巻き戻しを判定すると、前進直後に誤って巻き戻る（geometry.ts 参照）
  if (chain.length > 1) {
    var prev = chain[chain.length - 2];
    if (isNearTileCenter(prev, x, y)) {
      chain.pop();
      updateChainUI();
      return;
    }
  }
  // 延長候補はセル所属ではなく、末尾タイル中心からの移動方向で決める。
  // 斜めドラッグが直交タイルに吸い込まれるのを防ぐ（geometry.ts 参照）。
  // 候補は常に末尾の隣接タイル（または null）なので、末尾自身は返らない
  var pos = chainCandidateFromPoint(chain, x, y);
  if (!pos) { drawChainLine(); return; }
  var last = chain[chain.length - 1];
  if (pos.r === last.r && pos.c === last.c) { drawChainLine(); return; }
  if (inChain(pos.r, pos.c) >= 0) { drawChainLine(); return; }
  if (canExtend(chain, pos.r, pos.c)) {
    chain.push(pos);
    updateChainUI();
    beep(330 + chain.length * 24, 0.05);
  } else {
    drawChainLine();
  }
}
export function initInput(): void {
  boardEl.addEventListener("pointerdown", function (e) {
    if (state.over) return;
    var pos = tileFromPoint(e.clientX, e.clientY);
    if (!pos) return;
    e.preventDefault();
    // 以降の move/up は盤面が受け取る（指が少し外れても途切れない）
    try { boardEl.setPointerCapture(e.pointerId); } catch (err) { /* 未対応環境では無視 */ }
    dragging = true;
    pointerPos = { x: e.clientX, y: e.clientY };
    state.chain = [pos];
    updateChainUI();
    beep(330, 0.05);
  });
  boardEl.addEventListener("pointermove", function (e) {
    if (!dragging) return;
    // 速くなぞるとイベントが間引かれ、途中のタイルを取りこぼす。
    // 合体済みイベントをすべて通して軌跡どおりに判定する
    var evts: PointerEvent[] = (typeof e.getCoalescedEvents === "function") ? e.getCoalescedEvents() : [];
    if (!evts || evts.length === 0) evts = [e];
    for (var i = 0; i < evts.length; i++) {
      processDragPoint(evts[i].clientX, evts[i].clientY);
    }
  });
  function endDrag(): void {
    if (!dragging) return;
    dragging = false;
    pointerPos = null;
    commitChain();
  }
  boardEl.addEventListener("pointerup", endDrag);
  boardEl.addEventListener("pointercancel", endDrag);
  boardEl.addEventListener("pointerleave", function () { /* 盤外に出ても継続し、up で確定 */ });
}
