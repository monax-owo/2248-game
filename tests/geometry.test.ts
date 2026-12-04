// 2248 方向ベース延長判定（neighborInDirection）のテスト
// 末尾タイル中心からのオフセット（px）をピッチで正規化し、
// 距離 0.5 超で 8 方向セクタへ量子化する純粋関数を検証する。
import { describe, it, expect } from "vitest";
import { neighborInDirection, withinHalfPitch } from "../src/geometry.js";
import type { ChainPoint } from "../src/state.js";

const ROWS = 6;
const COLS = 5;
const LAST: ChainPoint = { r: 2, c: 2 };

function cand(dx: number, dy: number, opts?: {
  last?: ChainPoint; pitchX?: number; pitchY?: number; diagonal?: boolean;
}): ChainPoint | null {
  return neighborInDirection(
    opts?.last ?? LAST, dx, dy,
    opts?.pitchX ?? 100, opts?.pitchY ?? 100,
    opts?.diagonal ?? true, ROWS, COLS
  );
}

describe("neighborInDirection: 8方向", () => {
  it("右", () => { expect(cand(60, 0)).toEqual({ r: 2, c: 3 }); });
  it("右下", () => { expect(cand(50, 50)).toEqual({ r: 3, c: 3 }); });
  it("下", () => { expect(cand(0, 60)).toEqual({ r: 3, c: 2 }); });
  it("左下", () => { expect(cand(-50, 50)).toEqual({ r: 3, c: 1 }); });
  it("左", () => { expect(cand(-60, 0)).toEqual({ r: 2, c: 1 }); });
  it("左上", () => { expect(cand(-50, -50)).toEqual({ r: 1, c: 1 }); });
  it("上", () => { expect(cand(0, -60)).toEqual({ r: 1, c: 2 }); });
  it("右上", () => { expect(cand(50, -50)).toEqual({ r: 1, c: 3 }); });
});

describe("neighborInDirection: 斜めドラッグが直交に吸い込まれない", () => {
  // 旧方式（セル所属）では (55,-25) は「右のセル」、(30,-55) は「上のセル」に
  // 属し、直交タイルが先に選ばれていた。方向方式ではどちらも右上になる。
  it("右セルの隅を横切る座標でも右上", () => {
    expect(cand(55, -25)).toEqual({ r: 1, c: 3 });
  });
  it("上セルの隅を横切る座標でも右上", () => {
    expect(cand(30, -55)).toEqual({ r: 1, c: 3 });
  });
  it("45°の軌跡をたどると、最初に発火する候補が斜めタイル", () => {
    const path: Array<[number, number]> = [
      [10, -10], [20, -20], [30, -30], [36, -36], [50, -50], [70, -70],
    ];
    const got = path
      .map(([dx, dy]) => cand(dx, dy))
      .filter((p) => p !== null);
    expect(got[0]).toEqual({ r: 1, c: 3 });
    expect(got.every((p) => p.r === 1 && p.c === 3)).toBe(true);
  });
  it("左下への斜め軌跡でも同様", () => {
    expect(cand(-55, 25)).toEqual({ r: 3, c: 1 });
    expect(cand(-25, 55)).toEqual({ r: 3, c: 1 });
  });
});

describe("neighborInDirection: 直交ドラッグは従来どおり", () => {
  it("ほぼ水平なら右（多少の上下ブレは直交のまま）", () => {
    expect(cand(60, 10)).toEqual({ r: 2, c: 3 });
    expect(cand(60, 20)).toEqual({ r: 2, c: 3 });
    expect(cand(60, -20)).toEqual({ r: 2, c: 3 });
  });
  it("ほぼ垂直なら下", () => {
    expect(cand(10, 60)).toEqual({ r: 3, c: 2 });
    expect(cand(-20, 60)).toEqual({ r: 3, c: 2 });
  });
});

describe("neighborInDirection: しきい値", () => {
  it("中心付近では延長しない", () => {
    expect(cand(0, 0)).toBeNull();
    expect(cand(30, 30)).toBeNull(); // 距離 ~0.42
    expect(cand(49, 0)).toBeNull();  // 距離 0.49
  });
  it("半ピッチを超えたら延長する", () => {
    expect(cand(50, 0)).toEqual({ r: 2, c: 3 });   // 距離 0.5 ちょうど
    expect(cand(36, -36)).toEqual({ r: 1, c: 3 }); // 距離 ~0.51（斜め）
  });
});

describe("neighborInDirection: 盤面端", () => {
  const corner: ChainPoint = { r: 0, c: 0 };
  it("左上隅から盤外方向は null", () => {
    expect(cand(0, -60, { last: corner })).toBeNull();
    expect(cand(-60, 0, { last: corner })).toBeNull();
    expect(cand(-50, -50, { last: corner })).toBeNull();
  });
  it("左上隅から盤内方向は返る", () => {
    expect(cand(50, 50, { last: corner })).toEqual({ r: 1, c: 1 });
  });
  it("右下隅から盤外方向は null", () => {
    const br: ChainPoint = { r: ROWS - 1, c: COLS - 1 };
    expect(cand(0, 60, { last: br })).toBeNull();
    expect(cand(60, 0, { last: br })).toBeNull();
    expect(cand(-50, -50, { last: br })).toEqual({ r: ROWS - 2, c: COLS - 2 });
  });
});

describe("neighborInDirection: 斜め接続オフ", () => {
  it("斜めセクタは支配的な軸へ丸められる", () => {
    // 横成分が大きい → 右
    expect(cand(60, 30, { diagonal: false })).toEqual({ r: 2, c: 3 });
    // 縦成分が大きい → 上
    expect(cand(30, -60, { diagonal: false })).toEqual({ r: 1, c: 2 });
    // 45°ちょうどは横優先
    expect(cand(50, -50, { diagonal: false })).toEqual({ r: 2, c: 3 });
    expect(cand(-50, 50, { diagonal: false })).toEqual({ r: 2, c: 1 });
  });
  it("直交方向はそのまま", () => {
    expect(cand(0, 60, { diagonal: false })).toEqual({ r: 3, c: 2 });
    expect(cand(-60, 0, { diagonal: false })).toEqual({ r: 2, c: 1 });
  });
  it("丸めた先が盤外なら null", () => {
    const top: ChainPoint = { r: 0, c: 2 };
    expect(cand(30, -60, { last: top, diagonal: false })).toBeNull();
  });
});

describe("withinHalfPitch: 巻き戻し判定", () => {
  it("中心から半ピッチ未満なら true、ちょうど半ピッチは false", () => {
    expect(withinHalfPitch(30, 0, 100, 100)).toBe(true);
    expect(withinHalfPitch(49, 0, 100, 100)).toBe(true);
    expect(withinHalfPitch(50, 0, 100, 100)).toBe(false);
    expect(withinHalfPitch(0, 0, 100, 100)).toBe(true);
  });
  it("斜め隣接タイルの中点では false（前進中に巻き戻らない）", () => {
    // 直前タイル中心から見た斜め隣接タイルとの中点 = (50,-50)
    expect(withinHalfPitch(50, -50, 100, 100)).toBe(false);
    // 中心近くまで戻れば true
    expect(withinHalfPitch(35, -35, 100, 100)).toBe(true);
  });
  it("非正方形ピッチでもピッチ比で判定する", () => {
    expect(withinHalfPitch(0, 24, 100, 50)).toBe(true);
    expect(withinHalfPitch(0, 25, 100, 50)).toBe(false);
  });
});

describe("neighborInDirection: 非正方形ピッチ", () => {
  // 縦ピッチが半分（横長タイル）でも、グリッド空間で角度を見るので
  // セクタ判定がセル形状に追随する
  it("pitchY=50 では (26,-26) は右上になる", () => {
    expect(cand(26, -26, { pitchY: 50 })).toEqual({ r: 1, c: 3 });
  });
  it("pitchY=50 でも (60,10) は右のまま", () => {
    expect(cand(60, 10, { pitchY: 50 })).toEqual({ r: 2, c: 3 });
  });
});
