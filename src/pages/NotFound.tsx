// 未対応パス用（ルート: *404）
import { url } from "../link.js";

export default function NotFound() {
  return (
    <main class="page">
      <header class="game-head">
        <h1>404</h1>
        <p>このページは存在しません</p>
      </header>
      <nav class="toolbar" aria-label="画面移動">
        <a class="btn btn--ghost" href={url("/")}>← ハブへ戻る</a>
      </nav>
    </main>
  );
}
