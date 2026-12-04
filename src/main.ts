// エントリポイント: 旧 index.html のツールバー／オーバーレイの配線と起動処理
import "./styles.css";
import { applyTheme, applyFxClasses, buildSettings, buildLegend, hideOverlay } from "./ui.js";
import { newGame, undo } from "./engine.js";
import { initInput } from "./input.js";

document.getElementById("overlay-continue")!.addEventListener("click", hideOverlay);
document.getElementById("overlay-restart")!.addEventListener("click", newGame);

/* ==========================================================
   ツールバー
   ========================================================== */
document.getElementById("btn-new")!.addEventListener("click", newGame);
document.getElementById("btn-undo")!.addEventListener("click", undo);

/* ---------- 起動 ---------- */
initInput();
applyTheme();
applyFxClasses();
buildSettings();
buildLegend();
newGame();
