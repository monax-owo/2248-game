// サウンド（元コードから逐語移植）
import { settings } from "./state.js";

/* ---------- サウンド（WebAudio の短いトーン） ---------- */
var audioCtx: AudioContext | null = null;
export function beep(freq: number, dur: number): void {
  if (!settings.sound) return;
  try {
    var AC = window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    if (!audioCtx) audioCtx = new AC();
    if (audioCtx.state === "suspended") audioCtx.resume();
    var osc = audioCtx.createOscillator();
    var gain = audioCtx.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.08, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
    osc.connect(gain); gain.connect(audioCtx.destination);
    osc.start(); osc.stop(audioCtx.currentTime + dur);
  } catch (e) { /* 音が出ない環境では無視 */ }
}
