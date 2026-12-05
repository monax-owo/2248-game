// 内部リンクの href を配信ベースに合わせて組み立てる。
// 開発時は base "/"、本番（GitHub Pages）は "/2248-game/" になるため、
// href をベタ書きすると本番でベース配下から外れてしまう。
const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

export function url(path: string): string {
  return BASE + path;
}
