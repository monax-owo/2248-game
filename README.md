# 2248-game

モダンなデザインの2248パズルゲーム（静的書き出し版）。
単一HTMLでそのまま開けます。パステル／ネオンテーマ、設定項目、難易度相当の設定を含みます。
※ サーバー保存を持つ「保存版」は Muse 環境側で動作するもので、このリポジトリは外部で動く静的版です。

## 開発手順

Node.js と pnpm が必要です。

```sh
pnpm install   # 依存関係のインストール
pnpm dev       # 開発サーバー起動
pnpm build     # dist/ へビルド
pnpm preview   # ビルド結果のプレビュー
```

### 構成

- `index.html` — エントリHTML（`/src/main.js` を module として読みます）
- `src/main.js` — 起動処理とツールバー／オーバーレイの配線
- `src/state.js` — テーマ・設定定義・ゲーム状態・共有DOM参照
- `src/engine.js` — ゲームロジック（生成・合体・判定）
- `src/geometry.js` — 盤面の座標換算
- `src/ui.js` — 描画・設定UI・凡例・オーバーレイ
- `src/input.js` — ドラッグ（なぞり）入力処理
- `src/audio.js` — 効果音
- `src/styles.css` — スタイル全体
