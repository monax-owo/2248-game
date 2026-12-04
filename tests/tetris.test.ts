// テトリス ロジックテスト
import { describe, it, expect } from "vitest";
import {
  COLS, ROWS, SHAPES, PIECE_TYPES, createBoard, rotateMatrix, isValidPosition,
  placePiece, clearLines, dropY, createBag, scoreForLines, dropInterval,
  levelForLines, TETRIS_DIFFICULTIES,
} from "../src/games/tetris.js";

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("rotateMatrix", () => {
  it("4回回転で元に戻る（全ピース）", () => {
    for (const t of PIECE_TYPES) {
      let m = SHAPES[t];
      for (let i = 0; i < 4; i++) m = rotateMatrix(m, 1);
      expect(m).toEqual(SHAPES[t]);
      let m2 = SHAPES[t];
      for (let i = 0; i < 4; i++) m2 = rotateMatrix(m2, -1);
      expect(m2).toEqual(SHAPES[t]);
    }
  });
  it("時計回りと反時計回りは逆操作", () => {
    const t = SHAPES[3];
    expect(rotateMatrix(rotateMatrix(t, 1), -1)).toEqual(t);
  });
  it("セル数は保存される", () => {
    for (const t of PIECE_TYPES) {
      const count = (m: number[][]) => m.flat().filter(Boolean).length;
      expect(count(rotateMatrix(SHAPES[t], 1))).toBe(4);
    }
  });
});

describe("isValidPosition / placePiece / dropY", () => {
  it("空盤面では中央付近に置けるが、壁・床の外は不可", () => {
    const b = createBoard();
    expect(isValidPosition(b, SHAPES[3], 3, 0)).toBe(true);
    expect(isValidPosition(b, SHAPES[3], -1, 0)).toBe(false);
    expect(isValidPosition(b, SHAPES[3], COLS - 2, 0)).toBe(false);
    expect(isValidPosition(b, SHAPES[3], 3, ROWS - 1)).toBe(false);
  });
  it("既存ブロックと重なる位置は不可", () => {
    let b = createBoard();
    b = placePiece(b, SHAPES[2], 4, ROWS - 2);
    expect(b[ROWS - 1][4]).toBe(2);
    expect(isValidPosition(b, SHAPES[3], 3, ROWS - 2)).toBe(false);
    expect(isValidPosition(b, SHAPES[3], 0, ROWS - 2)).toBe(true);
  });
  it("placePiece は元の盤面を変更しない", () => {
    const b = createBoard();
    const b2 = placePiece(b, SHAPES[3], 3, ROWS - 3);
    expect(b.flat().every((v) => v === 0)).toBe(true);
    expect(b2.flat().filter(Boolean).length).toBe(4);
  });
  it("dropY は床・スタックの上に止まる", () => {
    const b = createBoard();
    expect(dropY(b, SHAPES[2], 4, 0)).toBe(ROWS - 2);
    const b2 = placePiece(b, SHAPES[2], 4, ROWS - 2);
    expect(dropY(b2, SHAPES[2], 4, 0)).toBe(ROWS - 4);
  });
});

describe("clearLines", () => {
  it("そろった行が消え、上から空行が補充される", () => {
    let b = createBoard();
    // 最下行を全部埋める
    for (let x = 0; x < COLS; x++) b[ROWS - 1][x] = 1;
    b[ROWS - 2][0] = 5;
    const { board, lines } = clearLines(b);
    expect(lines).toBe(1);
    expect(board.length).toBe(ROWS);
    expect(board[ROWS - 1][0]).toBe(5); // 1行落ちる
    expect(board[0].every((v) => v === 0)).toBe(true);
  });
  it("複数行同時消し", () => {
    let b = createBoard();
    for (let x = 0; x < COLS; x++) { b[ROWS - 1][x] = 1; b[ROWS - 2][x] = 2; }
    const { board, lines } = clearLines(b);
    expect(lines).toBe(2);
    expect(board.flat().every((v) => v === 0)).toBe(true);
  });
  it("そろっていなければ何も変わらない", () => {
    const b = createBoard();
    b[ROWS - 1][0] = 1;
    const { board, lines } = clearLines(b);
    expect(lines).toBe(0);
    expect(board[ROWS - 1][0]).toBe(1);
  });
  it("統合: 横向き I で最下行の4マスの隙間を埋めると1ライン消える", () => {
    let b = createBoard();
    for (let x = 0; x < COLS; x++) if (x < 3 || x > 6) b[ROWS - 1][x] = 7;
    const y = dropY(b, SHAPES[1], 3, 0);
    b = placePiece(b, SHAPES[1], 3, y);
    const { lines } = clearLines(b);
    expect(lines).toBe(1);
  });
});

describe("createBag", () => {
  it("各バッグは7種の順列（300バッグ）", () => {
    const rng = mulberry32(11);
    for (let i = 0; i < 300; i++) {
      const bag = createBag(rng);
      expect(bag.length).toBe(7);
      expect(new Set(bag).size).toBe(7);
      expect(bag.slice().sort()).toEqual([1, 2, 3, 4, 5, 6, 7]);
    }
  });
});

describe("スコアと難易度", () => {
  it("scoreForLines は基本点×レベル", () => {
    expect(scoreForLines(0, 1)).toBe(0);
    expect(scoreForLines(1, 1)).toBe(100);
    expect(scoreForLines(2, 1)).toBe(300);
    expect(scoreForLines(3, 1)).toBe(500);
    expect(scoreForLines(4, 1)).toBe(800);
    expect(scoreForLines(4, 5)).toBe(4000);
  });
  it("落下間隔はレベルで単調に速くなり、下限がある", () => {
    expect(dropInterval(1)).toBe(800);
    expect(dropInterval(5)).toBeLessThan(dropInterval(1));
    expect(dropInterval(10)).toBeLessThan(dropInterval(5));
    expect(dropInterval(100)).toBeGreaterThanOrEqual(60);
  });
  it("難易度プリセットは開始レベルが異なる3段階", () => {
    expect(TETRIS_DIFFICULTIES.map((d) => d.startLevel)).toEqual([1, 5, 10]);
  });
  it("レベルは10ラインごとに上がる", () => {
    expect(levelForLines(0, 1)).toBe(1);
    expect(levelForLines(9, 1)).toBe(1);
    expect(levelForLines(10, 1)).toBe(2);
    expect(levelForLines(25, 5)).toBe(7);
  });
});
