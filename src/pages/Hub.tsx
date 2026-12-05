// ハブのホーム（ルート: /）
// ゲームの一覧カードをレジストリ（games.ts）から描く。
// ゲームを増やすときはレジストリに1件追加するだけ（ルートは自動生成）。
import { For, Show } from "solid-js";
import { url } from "../link.js";
import { GAMES } from "../games.js";

export default function Hub() {
  return (
    <main class="page">
      <header class="game-head">
        <h1>パズルハブ</h1>
        <p>遊びたいゲームを選んでください</p>
      </header>

      <For each={GAMES}>
        {function (g) {
          return (
            <section class="panel">
              <div class="body">
                <p><strong>{g.title}</strong></p>
                <p>{g.description}</p>
                <div class="toolbar">
                  <a class="btn btn--primary" href={url(g.path)}>あそぶ</a>
                  <Show when={g.settingsPath}>
                    {function (sp) {
                      return <a class="btn" href={url(sp())}>設定</a>;
                    }}
                  </Show>
                </div>
              </div>
            </section>
          );
        }}
      </For>

      <p class="settings-note">
        ゲームの追加は、レジストリ（src/games.ts）への登録1件とルート1件で完結する構造になっています。
      </p>
    </main>
  );
}
