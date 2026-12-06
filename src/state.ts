// 状態・設定定義・テーマ・共有DOM参照（元 index.html のスクリプトから分割）

/* ---------- 型定義 ---------- */
export type SettingValue = string | number | boolean;

export interface SettingOptionObject { value: SettingValue; label: string; }
export type SettingOption = number | string | SettingOptionObject;

export interface SettingDef {
  key: string;
  name: string;
  desc: string;
  type: "select" | "toggle";
  valueType?: "string";
  options?: SettingOption[];
  defaultValue: SettingValue;
  appliesImmediately?: boolean;
}

/* 設定ストアの形（SETTINGS の key と対応） */
export interface Settings {
  theme: string;
  cols: number;
  rows: number;
  diagonal: boolean;
  doubleStep: boolean;
  initMax: number;
  spawnMin: number;
  spawnMax: number;
  target: number;
  undoLimit: number;
  pattern: boolean;
  neonTube: boolean;
  neonNumGlow: boolean;
  neonLed: boolean;
  neonCorner: boolean;
  neonPulse: boolean;
  animation: boolean;
  sound: boolean;
}

export interface ChainPoint { r: number; c: number; }

export interface HistorySnapshot { grid: number[][]; score: number; }

export interface GameState {
  grid: number[][];          // 指数（2^e）の2次元配列。0 は空き
  score: number;
  best: number;
  moves: number;
  undoLeft: number;
  history: HistorySnapshot[];  // アンドゥ用スナップショット
  chain: ChainPoint[];         // 現在のチェーン
  won: boolean;
  over: boolean;
}

/* renderTiles へ渡すアニメーション指定 */
export interface AnimInfo {
  spawn?: Record<string, boolean>;
  mergedAt?: ChainPoint | null;
}

/* ==========================================================
   SETTINGS — ゲーム設定の定義
   設定項目を増やすときは、ここに1エントリ追加するだけです。
   type: "select" | "toggle"
   appliesImmediately: true のものは新規ゲームなしで反映されます。
   ========================================================== */
export const SETTINGS: SettingDef[] = [
  {
    key: "theme", name: "テーマ", desc: "UIとタイルの配色セット（パステル基調／ネオン）",
    type: "select", valueType: "string",
    options: [
      { value: "pastel", label: "パステル" },
      { value: "neon", label: "ネオン" }
    ],
    defaultValue: "pastel", appliesImmediately: true
  },
  {
    key: "cols", name: "盤面の列数", desc: "横に並ぶタイルの数",
    type: "select", options: [4, 5, 6, 7], defaultValue: 5
  },
  {
    key: "rows", name: "盤面の行数", desc: "縦に並ぶタイルの数",
    type: "select", options: [5, 6, 7, 8], defaultValue: 6
  },
  {
    key: "diagonal", name: "斜め接続", desc: "斜め方向のタイルもつなげられるようにします",
    type: "toggle", defaultValue: true, appliesImmediately: true
  },
  {
    key: "doubleStep", name: "2倍ステップ", desc: "チェーンの途中で「同じ数字→2倍の数字」へ進めるルール",
    type: "toggle", defaultValue: true, appliesImmediately: true
  },
  {
    key: "initMax", name: "初期タイルの最大値", desc: "ゲーム開始時に置かれるタイルの上限",
    type: "select", options: [4, 8, 16, 32], defaultValue: 16
  },
  {
    key: "spawnMin", name: "出現タイルの最小値", desc: "新しく落ちてくるタイルの下限",
    type: "select", options: [2, 4, 8], defaultValue: 2
  },
  {
    key: "spawnMax", name: "出現タイルの最大値", desc: "新しく落ちてくるタイルの上限",
    type: "select", options: [8, 16, 32, 64], defaultValue: 16
  },
  {
    key: "target", name: "目標タイル", desc: "このタイルを作るとクリア表示が出ます（到達後も続行可）",
    type: "select",
    options: [
      { value: 512, label: "512" }, { value: 1024, label: "1024" },
      { value: 2048, label: "2048" }, { value: 4096, label: "4096" },
      { value: 0, label: "なし（エンドレス）" }
    ],
    defaultValue: 2048
  },
  {
    key: "undoLimit", name: "アンドゥ回数", desc: "「1手戻す」を使える回数（1ゲームあたり）",
    type: "select",
    options: [
      { value: 0, label: "使わない" }, { value: 1, label: "1回" },
      { value: 3, label: "3回" }, { value: 5, label: "5回" },
      { value: -1, label: "無制限" }
    ],
    defaultValue: 3
  },
  {
    key: "pattern", name: "模様・枠線で区別", desc: "パステルテーマで、色に加えて模様と細い輪郭でもタイルを区別します（カラーユニバーサルデザイン）",
    type: "toggle", defaultValue: true, appliesImmediately: true
  },
  {
    key: "neonTube", name: "ネオン発光：チューブ枠", desc: "ネオンテーマ時、タイルの縁を光る管にします。数字が上がるほど枠が二重・三重になります",
    type: "toggle", defaultValue: true, appliesImmediately: true
  },
  {
    key: "neonNumGlow", name: "ネオン発光：数字グロー", desc: "ネオンテーマ時、数字のグリフ自体を白に近い芯＋同色系3層のグローで発光させます。数字が上がるほど光が強く広くなります",
    type: "toggle", defaultValue: true, appliesImmediately: true
  },
  {
    key: "neonLed", name: "ネオン発光：LEDレベルバー", desc: "ネオンテーマ時、タイル下部に光るバーを表示します。本数＝指数（2は1本、4は2本…）です",
    type: "toggle", defaultValue: true, appliesImmediately: true
  },
  {
    key: "neonCorner", name: "ネオン発光：コーナーライト", desc: "ネオンテーマ時、四隅のライトが位に応じて点灯します（1隅→対角→3隅→全隅）",
    type: "toggle", defaultValue: false, appliesImmediately: true
  },
  {
    key: "neonPulse", name: "ネオン発光：パルスリング", desc: "ネオンテーマ時、合体した瞬間に同心の光のリングが外へ広がります。高位ほどリングが多くなります",
    type: "toggle", defaultValue: true, appliesImmediately: true
  },
  {
    key: "animation", name: "アニメーション", desc: "タイルの出現・合体時の動き",
    type: "toggle", defaultValue: true, appliesImmediately: true
  },
  {
    key: "sound", name: "サウンド", desc: "接続・合体時の効果音",
    type: "toggle", defaultValue: false, appliesImmediately: true
  }
];

/* ==========================================================
   設定ストア（localStorage に永続化）
   ========================================================== */
const SETTINGS_KEY = "hub.2248.settings";
const BEST_KEY = "hub.2248.best";

export const settings = {} as Settings;
SETTINGS.forEach(function (s) {
  (settings as unknown as Record<string, SettingValue>)[s.key] = s.defaultValue;
});
try {
  const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "null") as Record<string, SettingValue> | null;
  if (saved) {
    SETTINGS.forEach(function (s) {
      if (s.key in saved) {
        (settings as unknown as Record<string, SettingValue>)[s.key] = saved[s.key];
      }
    });
  }
} catch { /* 保存値が壊れていれば既定値のまま */ }

export function persistSettings(): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch { /* 保存できなくてもゲームは続行できる */ }
}

export function persistBest(best: number): void {
  try {
    localStorage.setItem(BEST_KEY, JSON.stringify(best));
  } catch { /* 同上 */ }
}

function loadBest(): number {
  try {
    const v = JSON.parse(localStorage.getItem(BEST_KEY) ?? "0") as number;
    return typeof v === "number" && v > 0 ? v : 0;
  } catch {
    return 0;
  }
}

/* ==========================================================
   ゲーム状態
   grid: 指数（2^e）の2次元配列。0 は空き。
   ========================================================== */
export const state: GameState = {
  grid: [],
  score: 0,
  best: loadBest(),
  moves: 0,
  undoLeft: 0,
  history: [],     // アンドゥ用スナップショット
  chain: [],       // 現在のチェーン [{r, c}, ...]
  won: false,
  over: false
};

/* 共有DOM参照。
   旧構成ではモジュール読み込み時に getElementById で確定していたが、
   Solid 版では画面コンポーネントがマウント時に bindDom で登録する。
   盤面まわりの要素はゲーム画面にしか存在しないため、参照側は
   ゲーム画面のマウント後にだけ触ること（drawChainLine は未登録時は何もしない）。
   登録するのは実際に読み取られる参照だけ（盤面・ラッパー・チェーン線）。
   プレビューやオーバーレイは signal 経由で描かれるため DOM 参照は持たない。 */
export let boardEl: HTMLElement;
export let wrapEl: HTMLElement;
export let polylineEl: HTMLElement;

export interface DomRefs {
  board?: HTMLElement;
  wrap?: HTMLElement;
  polyline?: SVGPolylineElement;
}

export function bindDom(refs: DomRefs): void {
  if (refs.board) boardEl = refs.board;
  if (refs.wrap) wrapEl = refs.wrap;
  if (refs.polyline) polylineEl = refs.polyline as unknown as HTMLElement;
}
