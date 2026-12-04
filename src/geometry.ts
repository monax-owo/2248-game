// 座標換算（元コードから逐語移植。換算式は変更していない）
import { settings, boardEl, wrapEl } from "./state.js";
import type { ChainPoint } from "./state.js";

/* ==========================================================
   チェーン（なぞり）操作
   ========================================================== */
/* 座標換算はすべてここに一本化する。
   以前は elementFromPoint でタイルを引いていたが、チェーン中のタイルは
   transform: scale で膨らむため、その見た目が隣のタイルの領域まで
   ヒットテストを横取りし、指の位置より判定が先行してズレて見えた。
   タイル間の隙間（gap）では盤面自体が返り、なぞりが途切れて
   選択しにくくもなっていた。軌跡の線も変形込みの rect から引いて
   いたので、指・判定・線が別々の経路で食い違っていた。
   盤面の実寸（矩形・padding・gap・列数/行数）から割り出す幾何計算に
   統一し、指の位置・タイル判定・線の座標を同じ原点でそろえる。
   隙間は中点で隣のタイルに割り当てるので、隙間上でも判定が途切れない */
export interface BoardMetrics {
  rect: DOMRect;
  padL: number;
  padT: number;
  gapX: number;
  gapY: number;
  cellW: number;
  cellH: number;
}

var metricsCache: BoardMetrics | null = null;
export function boardMetrics(): BoardMetrics {
  var rect = boardEl.getBoundingClientRect();
  if (metricsCache &&
      metricsCache.rect.left === rect.left && metricsCache.rect.top === rect.top &&
      metricsCache.rect.width === rect.width && metricsCache.rect.height === rect.height) {
    return metricsCache;
  }
  var cs = getComputedStyle(boardEl);
  var padL = parseFloat(cs.paddingLeft) || 0;
  var padT = parseFloat(cs.paddingTop) || 0;
  var padR = parseFloat(cs.paddingRight) || 0;
  var padB = parseFloat(cs.paddingBottom) || 0;
  var gapX = parseFloat(cs.columnGap) || 0;
  var gapY = parseFloat(cs.rowGap) || 0;
  metricsCache = {
    rect: rect, padL: padL, padT: padT,
    gapX: gapX, gapY: gapY,
    cellW: (rect.width - padL - padR - gapX * (settings.cols - 1)) / settings.cols,
    cellH: (rect.height - padT - padB - gapY * (settings.rows - 1)) / settings.rows
  };
  return metricsCache;
}

export function tileFromPoint(x: number, y: number): ChainPoint | null {
  var m = boardMetrics();
  var lx = x - m.rect.left - m.padL;
  var ly = y - m.rect.top - m.padT;
  var innerW = m.cellW * settings.cols + m.gapX * (settings.cols - 1);
  var innerH = m.cellH * settings.rows + m.gapY * (settings.rows - 1);
  // 盤面の padding の内側までを端タイルの判定に含める
  if (lx < -m.padL || ly < -m.padT || lx > innerW + m.gapX || ly > innerH + m.gapY) return null;
  var c = Math.floor((lx + m.gapX / 2) / (m.cellW + m.gapX));
  var r = Math.floor((ly + m.gapY / 2) / (m.cellH + m.gapY));
  if (c < 0) c = 0; if (c > settings.cols - 1) c = settings.cols - 1;
  if (r < 0) r = 0; if (r > settings.rows - 1) r = settings.rows - 1;
  return { r: r, c: c };
}

/* タイル中心の座標（board-wrap 左上を原点とする SVG 用）。
   変形前のレイアウト寸法から出すので、scale 中でも中心は動かない */
export function tileCenter(r: number, c: number): { x: number; y: number } {
  var m = boardMetrics();
  var wrapRect = wrapEl.getBoundingClientRect();
  return {
    x: m.rect.left - wrapRect.left + m.padL + c * (m.cellW + m.gapX) + m.cellW / 2,
    y: m.rect.top - wrapRect.top + m.padT + r * (m.cellH + m.gapY) + m.cellH / 2
  };
}

// buildBoard（ui.ts）からキャッシュを破棄するための最小限の追加
export function invalidateMetrics(): void { metricsCache = null; }
