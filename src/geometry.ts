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

/* ==========================================================
   方向ベースのチェーン延長候補
   ==========================================================
   以前は延長先も tileFromPoint の「ポインタが属するセル」で決めていた。
   セル境界はタイル中心から半ピッチの位置にあるため、斜めにドラッグすると
   軌跡は先に右セル（または上セル）の領域へ入り、その直交タイルが候補に
   なってしまう。斜めタイルのセルに入るのは両軸とも半ピッチを超えた後
   なので、同数の直交タイルがあるとそちらへ「吸い込まれて」繋がりにくい。
   そこで延長判定は、チェーン末尾タイルの中心からポインタへのベクトルを
   見る方式に変える。ピッチで割ってグリッド空間に正規化し、距離が 0.5
   （半ピッチ＝従来のセル境界と一致）を超えたら、角度を 8 方向のセクタ
   （45°刻み）へ量子化し、その方向の隣接タイルを候補にする。
   移動方向が斜めなら、軌跡が直交セルの隅をかすめても斜めタイルが選ばれる。
   斜め接続オフのときは、斜めセクタを支配的な軸の直交方向へ丸める
   （canExtend 側でも斜めは弾かれるため二重に安全）。 */
/* 8方向テーブル（セクタ番号順: 右→右下→下→左下→左→左上→上→右上）。
   y は下方向が正（行が増える） */
const DIR8: ReadonlyArray<readonly [number, number]> = [
  [0, 1], [1, 1], [1, 0], [1, -1], [0, -1], [-1, -1], [-1, 0], [-1, 1]
];

/* 末尾タイル中心からのオフセット（px）→ 方向の隣接タイル。純粋関数。
   しきい値未満・盤面外は null */
export function neighborInDirection(
  last: ChainPoint,
  dx: number, dy: number,
  pitchX: number, pitchY: number,
  diagonal: boolean,
  rows: number, cols: number
): ChainPoint | null {
  var gx = dx / pitchX;
  var gy = dy / pitchY;
  if (Math.sqrt(gx * gx + gy * gy) < 0.5) return null;
  var sector = Math.round(Math.atan2(gy, gx) / (Math.PI / 4));
  var idx = ((sector % 8) + 8) % 8;
  var dr = DIR8[idx][0];
  var dc = DIR8[idx][1];
  if (!diagonal && dr !== 0 && dc !== 0) {
    // 斜めオフ: 支配的な軸の直交方向へ丸める
    if (Math.abs(gx) >= Math.abs(gy)) { dr = 0; dc = gx > 0 ? 1 : -1; }
    else { dc = 0; dr = gy > 0 ? 1 : -1; }
  }
  var nr = last.r + dr;
  var nc = last.c + dc;
  if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) return null;
  return { r: nr, c: nc };
}

/* タイル中心のクライアント座標（boardMetrics 基準） */
function centerClient(m: BoardMetrics, r: number, c: number): { x: number; y: number } {
  return {
    x: m.rect.left + m.padL + c * (m.cellW + m.gapX) + m.cellW / 2,
    y: m.rect.top + m.padT + r * (m.cellH + m.gapY) + m.cellH / 2
  };
}

/* 現在のチェーン末尾から見た、ポインタ位置に対応する延長候補。
   盤面 metrics を使うラッパー（判定は neighborInDirection に委ねる） */
export function chainCandidateFromPoint(chain: ChainPoint[], x: number, y: number): ChainPoint | null {
  if (chain.length === 0) return null;
  var m = boardMetrics();
  var last = chain[chain.length - 1];
  var ctr = centerClient(m, last.r, last.c);
  return neighborInDirection(
    last, x - ctr.x, y - ctr.y,
    m.cellW + m.gapX, m.cellH + m.gapY,
    settings.diagonal, settings.rows, settings.cols
  );
}

/* ポインタがタイル中心から半ピッチ以内にあるか（グリッド空間距離 < 0.5）。
   巻き戻し判定用。純粋関数。
   延長はセル境界（半ピッチ）より手前＝末尾タイルのセル内にいる段階でも
   方向で発火するため、巻き戻しをセル所属で判定すると、斜め延長の直後に
   「直前タイルのセルにいる」と誤認して巻き戻ってしまう（振動する）。
   そこで巻き戻しは「直前タイルの中心へ半ピッチ以内まで戻った」ときだけに
   限定する。前進中は中心から遠ざかる一方なので誤発火せず、末尾タイルに
   吸着した状態で離せばチェーンはそのまま確定する */
export function withinHalfPitch(dx: number, dy: number, pitchX: number, pitchY: number): boolean {
  var gx = dx / pitchX;
  var gy = dy / pitchY;
  return gx * gx + gy * gy < 0.25;
}

/* ポインタが指定タイルの中心から半ピッチ以内にあるか（metrics ラッパー） */
export function isNearTileCenter(p: ChainPoint, x: number, y: number): boolean {
  var m = boardMetrics();
  var ctr = centerClient(m, p.r, p.c);
  return withinHalfPitch(x - ctr.x, y - ctr.y, m.cellW + m.gapX, m.cellH + m.gapY);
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
