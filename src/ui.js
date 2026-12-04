// 描画・設定UI・凡例・オーバーレイ（元コードから逐語移植）
import { THEME, settings, state, boardEl, wrapEl, previewEl, previewNumEl, polylineEl, overlayEl, tileEls } from "./state.js";
import { valueOf, tileColor, newGame } from "./engine.js";
import { tileCenter, invalidateMetrics } from "./geometry.js";
import { dragging, pointerPos } from "./input.js";

/* ==========================================================
   COMPONENT: Board / Tile の描画
   ========================================================== */
export function buildBoard() {
  invalidateMetrics();
  boardEl.innerHTML = "";
  tileEls.length = 0; // tileEls は共有配列のため再代入せず空にする
  boardEl.style.gridTemplateColumns = "repeat(" + settings.cols + ", 1fr)";
  for (var r = 0; r < settings.rows; r++) {
    tileEls.push([]);
    for (var c = 0; c < settings.cols; c++) {
      var el = document.createElement("div");
      el.className = "tile";
      el.dataset.r = r;
      el.dataset.c = c;
      var num = document.createElement("span");
      num.className = "num";
      el.appendChild(num);
      // ネオン発光パターン用のオーバーレイ要素（パステルでは非表示のまま）
      var corners = document.createElement("div");
      corners.className = "fx-corners";
      el.appendChild(corners);
      var leds = document.createElement("div");
      leds.className = "leds";
      el.appendChild(leds);
      boardEl.appendChild(el);
      tileEls[r].push(el);
    }
  }
}

export function renderTiles(anim) {
  for (var r = 0; r < settings.rows; r++) {
    for (var c = 0; c < settings.cols; c++) {
      var exp = state.grid[r][c];
      var el = tileEls[r][c];
      var numEl = el.querySelector(".num");
      el.classList.remove("spawn", "merged");
      if (exp > 0) {
        var v = valueOf(exp);
        var col = tileColor(exp);
        el.classList.add("filled");
        el.style.setProperty("--tile-bg", col.bg);
        el.style.setProperty("--tile-ink", col.ink);
        // 模様は指数の4種サイクル（隣同士は必ず違う模様になる）
        el.dataset.pattern = String((exp - 1) % 4);
        el.dataset.digits = String(v).length;
        // ネオン発光パターン用の位情報（tier=大まかな位、cstage=周期）
        el.dataset.tier = String(exp <= 4 ? 1 : exp <= 8 ? 2 : 3);
        el.dataset.cstage = String((exp - 1) % 4 + 1);
        // LEDレベルバー: 本数＝指数（最大12本）
        var ledsEl = el.querySelector(".leds");
        ledsEl.innerHTML = "";
        var barCount = Math.min(exp, 12);
        for (var b = 0; b < barCount; b++) ledsEl.appendChild(document.createElement("i"));
        numEl.textContent = v;
        if (anim && anim.spawn && anim.spawn[r + "," + c]) el.classList.add("spawn");
        if (anim && anim.mergedAt && anim.mergedAt.r === r && anim.mergedAt.c === c) {
          el.classList.add("merged");
          // 発光⑤ パルスリング: 合体時に同心リングを広げる（高位ほど多い）
          if (settings.theme === "neon" && settings.neonPulse && settings.animation) {
            var rings = exp <= 4 ? 1 : exp <= 8 ? 2 : 3;
            for (var ri = 0; ri < rings; ri++) {
              var ring = document.createElement("div");
              ring.className = "pulse-ring";
              ring.style.animationDelay = (ri * 110) + "ms";
              el.appendChild(ring);
              (function (node) { setTimeout(function () { node.remove(); }, 1400); })(ring);
            }
          }
        }
      } else {
        el.classList.remove("filled");
        delete el.dataset.pattern;
        delete el.dataset.tier;
        delete el.dataset.cstage;
        el.querySelector(".leds").innerHTML = "";
        numEl.textContent = "";
      }
    }
  }
}

export function renderStats() {
  document.getElementById("stat-score").textContent = state.score.toLocaleString();
  document.getElementById("stat-best").textContent = state.best.toLocaleString();
  var max = 0;
  state.grid.forEach(function (row) {
    row.forEach(function (e) { if (e > max) max = e; });
  });
  document.getElementById("stat-max").textContent = max ? valueOf(max).toLocaleString() : "0";
  var undoBtn = document.getElementById("btn-undo");
  undoBtn.disabled = state.history.length === 0 || state.undoLeft === 0;
  undoBtn.textContent = settings.undoLimit === -1
    ? "↩ 1手戻す"
    : "↩ 1手戻す（残り" + Math.max(state.undoLeft, 0) + "）";
}

export function drawChainLine() {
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

export function inChain(r, c) {
  for (var i = 0; i < state.chain.length; i++) {
    if (state.chain[i].r === r && state.chain[i].c === c) return i;
  }
  return -1;
}

export function updateChainUI() {
  // タイルのハイライト
  for (var r = 0; r < settings.rows; r++) {
    for (var c = 0; c < settings.cols; c++) {
      tileEls[r][c].classList.remove("in-chain", "is-last");
    }
  }
  state.chain.forEach(function (p, i) {
    tileEls[p.r][p.c].classList.add("in-chain");
    if (i === state.chain.length - 1) tileEls[p.r][p.c].classList.add("is-last");
  });
  // 接続ライン（判定と同じ幾何換算で引く）
  drawChainLine();
  // 合計プレビュー
  if (state.chain.length >= 2) {
    var res = valueOf(resultExpFor(chainSum(state.chain)));
    previewNumEl.textContent = res.toLocaleString();
    previewEl.classList.add("show");
  } else {
    previewEl.classList.remove("show");
  }
}

/* ==========================================================
   COMPONENT: Overlay
   ========================================================== */
export function showOverlay(title, text, canContinue) {
  document.getElementById("overlay-title").textContent = title;
  document.getElementById("overlay-text").textContent = text;
  document.getElementById("overlay-continue").style.display = canContinue ? "" : "none";
  overlayEl.classList.add("show");
}
export function hideOverlay() { overlayEl.classList.remove("show"); }

/* ==========================================================
   COMPONENT: Settings（SETTINGS 定義からフォームを生成）
   ========================================================== */
export function optionLabel(s, opt) {
  return (opt && typeof opt === "object") ? opt.label : String(opt);
}
export function optionValue(opt) {
  return (opt && typeof opt === "object") ? opt.value : opt;
}

export function buildSettings() {
  var body = document.getElementById("settings-body");
  body.innerHTML = "";

  SETTINGS.forEach(function (s) {
    var row = document.createElement("div");
    row.className = "setting";

    var meta = document.createElement("div");
    meta.className = "meta";
    var name = document.createElement("div");
    name.className = "name";
    name.textContent = s.name;
    var desc = document.createElement("div");
    desc.className = "desc";
    desc.textContent = s.desc;
    meta.appendChild(name);
    meta.appendChild(desc);
    row.appendChild(meta);

    if (s.type === "select") {
      var sel = document.createElement("select");
      sel.setAttribute("aria-label", s.name);
      s.options.forEach(function (opt) {
        var o = document.createElement("option");
        o.value = optionValue(opt);
        o.textContent = optionLabel(s, opt);
        if (optionValue(opt) === settings[s.key]) o.selected = true;
        sel.appendChild(o);
      });
      sel.addEventListener("change", function () {
        settings[s.key] = s.valueType === "string" ? sel.value : Number(sel.value);
        onSettingChanged(s);
      });
      row.appendChild(sel);
    } else if (s.type === "toggle") {
      var label = document.createElement("label");
      label.className = "switch";
      var input = document.createElement("input");
      input.type = "checkbox";
      input.checked = !!settings[s.key];
      input.setAttribute("aria-label", s.name);
      input.addEventListener("change", function () {
        settings[s.key] = input.checked;
        onSettingChanged(s);
      });
      label.appendChild(input);
      row.appendChild(label);
    }
    body.appendChild(row);
  });

  var note = document.createElement("p");
  note.className = "settings-note";
  note.textContent = "盤面サイズや出現タイルなどの設定は、「設定を適用して新しいゲーム」ボタンで反映されます。テーマ・ネオン発光・斜め接続・2倍ステップ・模様・枠線・アニメーション・サウンドはすぐに反映されます。";
  body.appendChild(note);

  var apply = document.createElement("button");
  apply.className = "btn btn--primary";
  apply.type = "button";
  apply.textContent = "設定を適用して新しいゲーム";
  apply.addEventListener("click", newGame);
  body.appendChild(apply);
}

export function applyTheme() {
  if (settings.theme === "neon") document.body.dataset.theme = "neon";
  else delete document.body.dataset.theme;
}

/* ネオン発光パターンのオン／オフを body クラスへ反映（CSS側で出し分ける） */
export function applyFxClasses() {
  var b = document.body;
  b.classList.toggle("fx-tube", !!settings.neonTube);
  b.classList.toggle("fx-numglow", !!settings.neonNumGlow);
  b.classList.toggle("fx-led", !!settings.neonLed);
  b.classList.toggle("fx-corner", !!settings.neonCorner);
  b.classList.toggle("fx-pulse", !!settings.neonPulse);
}

export function onSettingChanged(s) {
  if (s.key === "theme") {
    applyTheme();
    renderTiles(null);
    buildLegend();
  }
  if (s.key === "animation") {
    document.body.classList.toggle("no-anim", !settings.animation);
  }
  if (s.key === "pattern") {
    document.body.classList.toggle("no-pattern", !settings.pattern);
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
   COMPONENT: Legend（タイル凡例を THEME から生成）
   ========================================================== */
export function buildLegend() {
  var legend = document.getElementById("tile-legend");
  if (!legend) return;
  legend.innerHTML = "";
  var set = THEME.tileThemes[settings.theme] || THEME.tileThemes.pastel;
  set.forEach(function (col, i) {
    var chip = document.createElement("span");
    chip.className = "chip";
    var exp = i + 1;
    chip.textContent = valueOf(exp).toLocaleString();
    chip.style.backgroundColor = col.bg;
    chip.style.color = col.ink;
    if (settings.theme === "neon") {
      // ネオンの凡例は模様を使わず、盤面と同じく面のグラデーション＋グローで見せる
      chip.style.backgroundImage = "radial-gradient(circle at 50% 32%, #ffffff59 0%, " + col.bg + " 46%, " + col.bg + " 100%)";
      chip.style.boxShadow = "inset 0 0 10px " + col.bg + ", 0 0 12px " + col.bg + ", 0 0 24px " + col.bg + "4d";
      legend.appendChild(chip);
      return;
    }
    chip.style.boxShadow = "inset 0 0 0 2px " + col.ink + "6b";
    // 盤面と同じ模様ルールを凡例にも適用する
    var pattern = (exp - 1) % 4;
    if (pattern === 1 || pattern === 3) {
      chip.style.backgroundImage = "repeating-linear-gradient(" + (pattern === 1 ? "45deg" : "-45deg") +
        ", " + col.ink + "21 0 5px, transparent 5px 12px)";
    } else if (pattern === 2) {
      chip.style.backgroundImage = "radial-gradient(circle, " + col.ink + "2b 2px, transparent 2.6px)";
      chip.style.backgroundSize = "12px 12px";
    }
    legend.appendChild(chip);
  });
}
