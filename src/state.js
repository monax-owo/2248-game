// 状態・設定定義・テーマ・共有DOM参照（元 index.html のスクリプトから分割）

/* ==========================================================
   THEME — タイルの見た目（指数 → 色）
   デザイン変更はここを書き換えるだけでOKです。
   配列は指数 1（=2）から順に並び、最後まで来たら繰り返します。
   ========================================================== */
export const THEME = {
  // 配色方針: パステル基調 × カラーユニバーサルデザイン（CUD）
  // ・2 は空色から始め、数字が上がるごとに色相環を 60° ずつ回す。
  //   6段階で一周し、7段階目以降は同じ色相を明度を変えて再利用する。
  // ・色相だけでなく明度（HSLの L）も隣同士で 10 以上ジグザグに変え、
  //   同時に画面に出る隣接タイル同士の背景コントラスト比を
  //   すべて 1.29 以上・輝度差 0.18 以上にし、グレースケールでも
  //   順序が読めるようにした（パステルの同明度グラデーションは廃止）。
  // ・文字色は純黒ではなくタイルと同系色の濃色。背景との実測
  //   コントラスト比は全色 5.40〜8.59:1 で WCAG AA（4.5:1）以上。
  // ・色以外の手がかりとして、renderTiles が指数に応じて4種の模様
  //   （無地／斜線／ドット／逆斜線）と同系色の細い輪郭リングを付ける。
  //   模様・リングは同系濃色の低不透明度で、黒い要素は使わない。
  // ・テーマ「ネオン」は同じ色相順・同じ明度ジグザグのまま彩度だけを
  //   上げた別セット。文字コントラストは全色 5.04:1 以上を実測。
  tileThemes: {
    pastel: [
      { bg: "#CAE8F6", ink: "#19516B" },  // 2     空色
      { bg: "#B09ADF", ink: "#33196B" },  // 4     ラベンダー
      { bg: "#F7D4EC", ink: "#6B1951" },  // 8     ピンク
      { bg: "#F2B092", ink: "#6B3319" },  // 16    ピーチ
      { bg: "#E2EEC9", ink: "#4B6317" },  // 32    黄緑
      { bg: "#9AD6AD", ink: "#135327" },  // 64    ミント
      { bg: "#D0EAF5", ink: "#19516B" },  // 128   空色（明度違い）
      { bg: "#B4A1DE", ink: "#33196B" },  // 256   ラベンダー（明度違い）
      { bg: "#F6DAED", ink: "#6B1951" },  // 512   ピンク（明度違い）
      { bg: "#EFB59A", ink: "#6B3319" },  // 1024  ピーチ（明度違い）
      { bg: "#E4EECE", ink: "#4B6317" },  // 2048  黄緑（明度違い）
      { bg: "#9FD6B0", ink: "#135327" }   // 4096〜 ミント（明度違い・以降繰り返し）
    ],
    neon: [
      { bg: "#2EB9FA", ink: "#031E2A" },  // 2     ネオン空色
      { bg: "#7E47F5", ink: "#FFFFFF" },  // 4     ネオン紫
      { bg: "#FA4CC3", ink: "#2A031E" },  // 8     ネオンピンク
      { bg: "#FF6D29", ink: "#2A1003" },  // 16    ネオンオレンジ
      { bg: "#B2F425", ink: "#1E2A03" },  // 32    ネオン黄緑
      { bg: "#13EC58", ink: "#032A10" },  // 64    ネオン緑
      { bg: "#06ACF9", ink: "#031E2A" },  // 128   ネオン空色（明度違い）
      { bg: "#9264F7", ink: "#10032A" },  // 256   ネオン紫（明度違い）
      { bg: "#FA42C0", ink: "#2A031E" },  // 512   ネオンピンク（明度違い）
      { bg: "#FF8952", ink: "#2A1003" },  // 1024  ネオンオレンジ（明度違い）
      { bg: "#BBF53D", ink: "#1E2A03" },  // 2048  ネオン黄緑（明度違い）
      { bg: "#2FEE6C", ink: "#032A10" }   // 4096〜 ネオン緑（明度違い・以降繰り返し）
    ]
  }
};

/* ==========================================================
   SETTINGS — ゲーム設定の定義
   設定項目を増やすときは、ここに1エントリ追加するだけです。
   type: "select" | "toggle"
   appliesImmediately: true のものは新規ゲームなしで反映されます。
   ========================================================== */
export const SETTINGS = [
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
   設定ストア（メモリ内のみ保持）
   ========================================================== */
export const settings = {};
SETTINGS.forEach(function (s) { settings[s.key] = s.defaultValue; });

/* ==========================================================
   ゲーム状態
   grid: 指数（2^e）の2次元配列。0 は空き。
   ========================================================== */
export const state = {
  grid: [],
  score: 0,
  best: 0,
  moves: 0,
  undoLeft: 0,
  history: [],     // アンドゥ用スナップショット
  chain: [],       // 現在のチェーン [{r, c}, ...]
  won: false,
  over: false
};

export const boardEl = document.getElementById("board");
export const wrapEl = document.getElementById("board-wrap");
export const previewEl = document.getElementById("chain-preview");
export const previewNumEl = document.getElementById("chain-preview-num");
export const polylineEl = document.getElementById("chain-polyline");
export const overlayEl = document.getElementById("overlay");
export const tileEls = []; // grid と対応する DOM
