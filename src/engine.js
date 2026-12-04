// ゲームロジック（元コードから逐語移植。アルゴリズムは変更していない）
import { THEME, settings, state } from "./state.js";
import { buildBoard, renderTiles, renderStats, updateChainUI, showOverlay, hideOverlay } from "./ui.js";
import { beep } from "./audio.js";

/* ---------- ユーティリティ ---------- */
export function valueOf(exp) { return Math.pow(2, exp); }
export function expOfValue(v) { return Math.round(Math.log2(v)); }
export function tileColor(exp) {
  var set = THEME.tileThemes[settings.theme] || THEME.tileThemes.pastel;
  return set[(exp - 1) % set.length];
}
export function resultExpFor(sum) {
  var e = Math.ceil(Math.log2(sum));
  return Math.max(e, 1);
}
export function weightedExp(minExp, maxExp) {
  // 小さい数字ほど出やすい重み付き抽選
  var pool = [];
  for (var e = minExp; e <= maxExp; e++) {
    var w = maxExp - e + 1;
    for (var i = 0; i < w * w; i++) pool.push(e);
  }
  return pool[Math.floor(Math.random() * pool.length)];
}

/* ==========================================================
   ゲームロジック
   ========================================================== */
export function newGame() {
  state.grid = [];
  for (var r = 0; r < settings.rows; r++) {
    var row = [];
    for (var c = 0; c < settings.cols; c++) {
      row.push(weightedExp(expOfValue(settings.spawnMin), expOfValue(settings.initMax)));
    }
    state.grid.push(row);
  }
  state.score = 0;
  state.moves = 0;
  state.history = [];
  state.undoLeft = settings.undoLimit;
  state.chain = [];
  state.won = false;
  state.over = false;
  hideOverlay();
  buildBoard();
  renderTiles(null);
  renderStats();
  updateChainUI();
}

export function neighbors(r, c) {
  var dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  if (settings.diagonal) dirs = dirs.concat([[-1, -1], [-1, 1], [1, -1], [1, 1]]);
  var out = [];
  dirs.forEach(function (d) {
    var nr = r + d[0], nc = c + d[1];
    if (nr >= 0 && nr < settings.rows && nc >= 0 && nc < settings.cols) out.push([nr, nc]);
  });
  return out;
}

export function canExtend(chain, r, c) {
  if (chain.length === 0) return true;
  var last = chain[chain.length - 1];
  if (Math.abs(last.r - r) > 1 || Math.abs(last.c - c) > 1) return false;
  if (!settings.diagonal && last.r !== r && last.c !== c) return false;
  var lastExp = state.grid[last.r][last.c];
  var exp = state.grid[r][c];
  if (chain.length === 1) return exp === lastExp; // 最初の2つは同数必須
  if (exp === lastExp) return true;
  if (settings.doubleStep && exp === lastExp + 1) return true;
  return false;
}

export function chainSum(chain) {
  return chain.reduce(function (acc, p) { return acc + valueOf(state.grid[p.r][p.c]); }, 0);
}

export function hasAnyMove() {
  for (var r = 0; r < settings.rows; r++) {
    for (var c = 0; c < settings.cols; c++) {
      var ns = neighbors(r, c);
      for (var i = 0; i < ns.length; i++) {
        if (state.grid[ns[i][0]][ns[i][1]] === state.grid[r][c]) return true;
      }
    }
  }
  return false;
}

export function commitChain() {
  var chain = state.chain;
  if (chain.length < 2) { state.chain = []; updateChainUI(); return; }

  // アンドゥ用スナップショット
  state.history.push({
    grid: state.grid.map(function (row) { return row.slice(); }),
    score: state.score
  });
  if (state.history.length > 50) state.history.shift();

  var sum = chainSum(chain);
  var resExp = resultExpFor(sum);
  var last = chain[chain.length - 1];

  chain.forEach(function (p) { state.grid[p.r][p.c] = 0; });
  state.grid[last.r][last.c] = resExp;
  state.score += valueOf(resExp);
  state.moves++;
  if (state.score > state.best) state.best = state.score;

  // 重力＋新規タイル補充
  var spawned = {};
  for (var c = 0; c < settings.cols; c++) {
    var stack = [];
    for (var r = settings.rows - 1; r >= 0; r--) {
      if (state.grid[r][c] > 0) stack.push(state.grid[r][c]);
    }
    for (var rr = settings.rows - 1; rr >= 0; rr--) {
      if (stack.length) {
        state.grid[rr][c] = stack.shift();
      } else {
        state.grid[rr][c] = weightedExp(expOfValue(settings.spawnMin), expOfValue(settings.spawnMax));
        spawned[rr + "," + c] = true;
      }
    }
  }

  state.chain = [];
  updateChainUI();
  renderTiles({ spawn: spawned, mergedAt: last });
  renderStats();
  beep(520 + resExp * 30, 0.15);

  // 目標到達チェック
  if (settings.target > 0 && !state.won && valueOf(resExp) >= settings.target) {
    state.won = true;
    showOverlay(
      "🎉 " + settings.target.toLocaleString() + " 到達！",
      "目標タイルを作りました。スコア " + state.score.toLocaleString() + " 点。このまま続けることもできます。",
      true
    );
    return;
  }
  // ゲームオーバーチェック
  if (!hasAnyMove()) {
    state.over = true;
    showOverlay(
      "ゲームオーバー",
      "つなげられる組み合わせがなくなりました。最終スコア " + state.score.toLocaleString() + " 点です。",
      false
    );
  }
}

export function undo() {
  if (!state.history.length || state.undoLeft === 0) return;
  var snap = state.history.pop();
  state.grid = snap.grid;
  state.score = snap.score;
  if (settings.undoLimit > 0) state.undoLeft--;
  state.chain = [];
  state.over = false;
  hideOverlay();
  updateChainUI();
  renderTiles(null);
  renderStats();
}
