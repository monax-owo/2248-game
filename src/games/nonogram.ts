// ノノグラム ロジック（UI 非依存の純粋モジュール）
// 生成はランダム模様からヒントを計算する方式。解の一意性は保証しないが、
// クリア判定は「塗ったマスが正解模様と完全一致」で行う。
export interface NgDifficulty {
  id: string;
  label: string;
  size: number;
}

export const NG_DIFFICULTIES: NgDifficulty[] = [
  { id: "easy", label: "かんたん 5×5", size: 5 },
  { id: "normal", label: "ふつう 10×10", size: 10 },
  { id: "hard", label: "むずかしい 15×15", size: 15 },
];

/* ランダム模様を生成する。全行・全列が「全部塗り／全部空き」にならない
   模様を優先して引き直す（ヒントが意味を持つように）。 */
export function generatePattern(
  size: number, density = 0.55, rng: () => number = Math.random
): boolean[] {
  const total = size * size;
  for (let attempt = 0; attempt < 200; attempt++) {
    const pattern = Array.from({ length: total }, () => rng() < density);
    const filled = pattern.filter(Boolean).length;
    if (filled < total * 0.25 || filled > total * 0.8) continue;
    let degenerate = false;
    for (let k = 0; k < size && !degenerate; k++) {
      let rowAll = true, rowNone = true, colAll = true, colNone = true;
      for (let j = 0; j < size; j++) {
        const rv = pattern[k * size + j];
        const cv = pattern[j * size + k];
        if (rv) rowNone = false; else rowAll = false;
        if (cv) colNone = false; else colAll = false;
      }
      if (rowAll || rowNone || colAll || colNone) degenerate = true;
    }
    if (!degenerate) return pattern;
  }
  // フォールバック: チェッカーボード
  return Array.from({ length: total }, (_, i) => {
    const x = i % size, y = Math.floor(i / size);
    return (x + y) % 2 === 0;
  });
}

/* 1列分のヒント（連続する塗りマスの長さの列）。空なら [0] */
export function lineHints(line: boolean[]): number[] {
  const hints: number[] = [];
  let run = 0;
  for (const v of line) {
    if (v) run++;
    else if (run > 0) { hints.push(run); run = 0; }
  }
  if (run > 0) hints.push(run);
  return hints.length ? hints : [0];
}

export interface NgHints {
  rows: number[][];
  cols: number[][];
}

export function computeHints(pattern: boolean[], size: number): NgHints {
  const rows: number[][] = [];
  const cols: number[][] = [];
  for (let r = 0; r < size; r++) {
    rows.push(lineHints(pattern.slice(r * size, r * size + size)));
  }
  for (let c = 0; c < size; c++) {
    const col: boolean[] = [];
    for (let r = 0; r < size; r++) col.push(pattern[r * size + c]);
    cols.push(lineHints(col));
  }
  return { rows, cols };
}

/* クリア判定: 塗ったマスが正解模様と完全一致するか（×印は不問） */
export function checkWin(pattern: boolean[], filled: boolean[]): boolean {
  if (pattern.length !== filled.length) return false;
  for (let i = 0; i < pattern.length; i++) {
    if (pattern[i] !== filled[i]) return false;
  }
  return true;
}
