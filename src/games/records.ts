// ゲーム記録の localStorage 保存ヘルパー
// キーは "hub.<gameId>.<name>" でゲーム別に分離する。
export function loadRecord<T>(gameId: string, name: string, fallback: T): T {
  try {
    const raw = localStorage.getItem("hub." + gameId + "." + name);
    if (raw == null) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function saveRecord(gameId: string, name: string, value: unknown): void {
  try {
    localStorage.setItem("hub." + gameId + "." + name, JSON.stringify(value));
  } catch {
    /* 保存できない環境では無視 */
  }
}
