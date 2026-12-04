// 描画・設定UI・凡例・オーバーレイ（元コードから逐語移植）
import { SETTINGS, settings, state, boardEl, wrapEl, previewEl, previewNumEl, polylineEl, overlayEl, tileEls } from "./state.js";
import type { AnimInfo, SettingDef, SettingOption, SettingValue } from "./state.js";
import { valueOf, resultExpFor, chainSum, newGame } from "./engine.js";
import { tileCenter, invalidateMetrics } from "./geometry.js";
import { dragging, pointerPos } from "./input.js";

/* ==========================================================
   COMPONENT: Board / Tile の描画
   ========================================================== */
export function buildBoard(): void {
  invalidateMetrics();
  boardEl.innerHTML = "";
  tileEls.length = 0; // tileEls は共有配列のため再代入せず空にする
  boardEl.style.gridTemplateColumns = "repeat(" + settings.cols + ", 1fr)";
  for (var r = 0; r < settings.rows; r++) {
    tileEls.push([]);
    for (var c = 0; c < settings.cols; c++) {
      var el = document.createElement("div");
      el.className = "tile";
      el.dataset.r = String(r);
      el.dataset.c = String(c);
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

export function renderTiles(anim: AnimInfo | null): void {
  for (var r = 0; r < settings.rows; r++) {
    for (var c = 0; c < settings.cols; c++) {
      var exp = state.grid[r][c];
      var el = tileEls[r][c];
      var numEl = el.querySelector(".num") as HTMLElement;
      el.classList.remove("spawn", "merged");
      if (exp > 0) {
        var v = valueOf(exp);
        el.classList.add("filled");
        // 色は CSS のパレット変数が決める。JS は指数（パレット位置）だけを渡す
        el.dataset.exp = String((exp - 1) % 12 + 1);
        // 模様は指数の4種サイクル（隣同士は必ず違う模様になる）
        el.dataset.pattern = String((exp - 1) % 4);
        el.dataset.digits = String(String(v).length);
        // ネオン発光パターン用の位情報（tier=大まかな位、cstage=周期）
        el.dataset.tier = String(exp <= 4 ? 1 : exp <= 8 ? 2 : 3);
        el.dataset.cstage = String((exp - 1) % 4 + 1);
        // LEDレベルバー: 本数＝指数（最大12本）
        var ledsEl = el.querySelector(".leds") as HTMLElement;
        ledsEl.innerHTML = "";
        var barCount = Math.min(exp, 12);
        for (var b = 0; b < barCount; b++) ledsEl.appendChild(document.createElement("i"));
        numEl.textContent = String(v);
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
        delete el.dataset.exp;
        delete el.dataset.pattern;
        delete el.dataset.tier;
        delete el.dataset.cstage;
        (el.querySelector(".leds") as HTMLElement).innerHTML = "";
        numEl.textContent = "";
      }
    }
  }
}

export function renderStats(): void {
  document.getElementById("stat-score")!.textContent = state.score.toLocaleString();
  document.getElementById("stat-best")!.textContent = state.best.toLocaleString();
  var max = 0;
  state.grid.forEach(function (row) {
    row.forEach(function (e) { if (e > max) max = e; });
  });
  document.getElementById("stat-max")!.textContent = max ? valueOf(max).toLocaleString() : "0";
  var undoBtn = document.getElementById("btn-undo") as HTMLButtonElement;
  undoBtn.disabled = state.history.length === 0 || state.undoLeft === 0;
  undoBtn.textContent = settings.undoLimit === -1
    ? "↩ 1手戻す"
    : "↩ 1手戻す（残り" + Math.max(state.undoLeft, 0) + "）";
}

export function drawChainLine(): void {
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
export function showOverlay(title: string, text: string, canContinue: boolean): void {
  document.getElementById("overlay-title")!.textContent = title;
  document.getElementById("overlay-text")!.textContent = text;
  document.getElementById("overlay-continue")!.style.display = canContinue ? "" : "none";
  overlayEl.classList.add("show");
}
export function hideOverlay(): void { overlayEl.classList.remove("show"); }

/* ==========================================================
   COMPONENT: Settings（SETTINGS 定義からフォームを生成）
   ========================================================== */
export function optionLabel(s: SettingDef, opt: SettingOption): string {
  return (opt && typeof opt === "object") ? opt.label : String(opt);
}
export function optionValue(opt: SettingOption): SettingValue {
  return (opt && typeof opt === "object") ? opt.value : opt;
}

export function buildSettings(): void {
  var body = document.getElementById("settings-body")!;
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
      (s.options ?? []).forEach(function (opt) {
        var o = document.createElement("option");
        o.value = String(optionValue(opt));
        o.textContent = optionLabel(s, opt);
        if (optionValue(opt) === settings[s.key as keyof typeof settings]) o.selected = true;
        sel.appendChild(o);
      });
      sel.addEventListener("change", function () {
        (settings as unknown as Record<string, SettingValue>)[s.key] = s.valueType === "string" ? sel.value : Number(sel.value);
        onSettingChanged(s);
      });
      row.appendChild(sel);
    } else if (s.type === "toggle") {
      var label = document.createElement("label");
      label.className = "switch";
      var input = document.createElement("input");
      input.type = "checkbox";
      input.checked = !!settings[s.key as keyof typeof settings];
      input.setAttribute("aria-label", s.name);
      input.addEventListener("change", function () {
        (settings as unknown as Record<string, SettingValue>)[s.key] = input.checked;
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

export function applyTheme(): void {
  // テーマ切替はルート要素（html）の data-theme 属性ひとつで決まる
  document.documentElement.dataset.theme = settings.theme;
}

/* ネオン発光パターンのオン／オフを body クラスへ反映（CSS側で出し分ける） */
export function applyFxClasses(): void {
  var b = document.documentElement;
  b.classList.toggle("fx-tube", !!settings.neonTube);
  b.classList.toggle("fx-numglow", !!settings.neonNumGlow);
  b.classList.toggle("fx-led", !!settings.neonLed);
  b.classList.toggle("fx-corner", !!settings.neonCorner);
  b.classList.toggle("fx-pulse", !!settings.neonPulse);
}

export function onSettingChanged(s: SettingDef): void {
  if (s.key === "theme") {
    applyTheme();
    renderTiles(null);
    buildLegend();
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
   COMPONENT: Legend（タイル凡例。色は CSS パレット変数から）
   ========================================================== */
export function buildLegend(): void {
  var legend = document.getElementById("tile-legend");
  if (!legend) return;
  legend.innerHTML = "";
  // 凡例の色・模様・グローは CSS のパレット変数と data-* ルールで決まる。
  // ここでは指数（パレット位置と模様種）だけを渡す。パレットは全12色。
  for (var i = 0; i < 12; i++) {
    var chip = document.createElement("span");
    chip.className = "chip";
    var exp = i + 1;
    chip.dataset.exp = String(exp);
    chip.dataset.pattern = String((exp - 1) % 4);
    chip.textContent = valueOf(exp).toLocaleString();
    legend.appendChild(chip);
  }
}
