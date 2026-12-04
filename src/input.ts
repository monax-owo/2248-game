// ドラッグ（なぞり）入力処理（元コードから逐語移植）
import { state, boardEl } from "./state.js";
import { tileFromPoint } from "./geometry.js";
import { canExtend, commitChain } from "./engine.js";
import { updateChainUI, drawChainLine, inChain } from "./ui.js";
import { beep } from "./audio.js";

/* ドラッグ中の指の位置（クライアント座標）。軌跡の末端を指に追随させる */
export let pointerPos: { x: number; y: number } | null = null;

export let dragging = false;
function processDragPoint(x: number, y: number): void {
  pointerPos = { x: x, y: y };
  var pos = tileFromPoint(x, y);
  if (!pos) { drawChainLine(); return; }
  var chain = state.chain;
  var last = chain[chain.length - 1];
  if (pos.r === last.r && pos.c === last.c) { drawChainLine(); return; }
  // 1つ前に戻ったらチェーンを巻き戻す
  if (chain.length > 1) {
    var prev = chain[chain.length - 2];
    if (pos.r === prev.r && pos.c === prev.c) {
      chain.pop();
      updateChainUI();
      return;
    }
  }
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
