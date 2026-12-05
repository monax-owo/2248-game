// ルート定義（@solidjs/router 2.x: createRouter + config オブジェクト方式）
// /            … ハブのホーム（ゲーム一覧）
// /2248        … 2248 ゲーム画面（レジストリから生成）
// /2248/settings … 2248 設定画面（レジストリから生成）
import { createRouter, defineRoutes } from "@solidjs/router";
import type { RouteDefinition } from "@solidjs/router";
import Hub from "./pages/Hub.js";
import NotFound from "./pages/NotFound.js";
import { GAMES } from "./games.js";

const gameRoutes: RouteDefinition[] = [];
GAMES.forEach(function (g) {
  gameRoutes.push({ path: g.path, component: g.component });
  if (g.settingsPath && g.settingsComponent) {
    gameRoutes.push({ path: g.settingsPath, component: g.settingsComponent });
  }
});

export const routes = defineRoutes([
  { path: "/", component: Hub },
  ...gameRoutes,
  { path: "*404", component: NotFound },
]);

// base は Vite の base 設定（import.meta.env.BASE_URL）と一致させる。
// 開発時は "/"、本番は GitHub Pages のサブパス "/2248-game/"。
export const Router = createRouter({ routes, base: import.meta.env.BASE_URL });
