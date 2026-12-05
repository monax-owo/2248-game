import { copyFileSync } from "node:fs";
import { join } from "node:path";
import { defineConfig } from "vite";
import type { Plugin } from "vite";
import solid from "vite-plugin-solid";

// GitHub Pages は未知パスに 404.html を返すので、ビルド済み index.html の
// コピーを同梱して SPA のディープリンク（/2248-game/2248 等）でも
// アプリが起動できるようにする。
function spaFallback404(): Plugin {
  let outDir = "dist";
  return {
    name: "spa-fallback-404",
    apply: "build",
    configResolved(config) {
      outDir = config.build.outDir;
    },
    closeBundle() {
      copyFileSync(join(outDir, "index.html"), join(outDir, "404.html"));
    },
  };
}

// 本番（build / preview）は GitHub Pages のプロジェクトサイト配下
// /2248-game/ で配信されるため base を付ける。開発サーバは / のまま。
export default defineConfig(function ({ mode }) {
  return {
    base: mode === "production" ? "/2248-game/" : "/",
    plugins: [solid(), spaFallback404()],
  };
});
