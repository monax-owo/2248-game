// 2248 設定画面（ルート: /2248/settings）
// 旧設定パネル（details）を独立画面にしたもの。項目は SETTINGS 定義から生成する。
import { For, Show } from "solid-js";
import { url } from "../link.js";
import { SETTINGS, settings } from "../state.js";
import type { SettingDef, SettingValue } from "../state.js";
import { onSettingChanged, optionLabel, optionValue, applyTheme, applyFxClasses } from "../ui.js";
import { newGame } from "../engine.js";

function SettingRow(props: { def: SettingDef }) {
  return (
    <div class="setting">
      <div class="meta">
        <div class="name">{props.def.name}</div>
        <div class="desc">{props.def.desc}</div>
      </div>
      <Show
        when={props.def.type === "select"}
        fallback={
          <label class="switch">
            <input
              type="checkbox"
              aria-label={props.def.name}
              checked={!!settings[props.def.key as keyof typeof settings]}
              onChange={function (e) {
                (settings as unknown as Record<string, SettingValue>)[props.def.key] = e.currentTarget.checked;
                onSettingChanged(props.def);
              }}
            />
          </label>
        }
      >
        <select
          aria-label={props.def.name}
          onChange={function (e) {
            (settings as unknown as Record<string, SettingValue>)[props.def.key] =
              props.def.valueType === "string" ? e.currentTarget.value : Number(e.currentTarget.value);
            onSettingChanged(props.def);
          }}
        >
          <For each={props.def.options ?? []}>
            {function (opt) {
              return (
                <option
                  value={String(optionValue(opt))}
                  selected={optionValue(opt) === settings[props.def.key as keyof typeof settings]}
                >
                  {optionLabel(props.def, opt)}
                </option>
              );
            }}
          </For>
        </select>
      </Show>
    </div>
  );
}

export default function Settings2248() {
  // 永続化された設定（テーマ・発光）を設定画面でも即時反映する
  applyTheme();
  applyFxClasses();
  return (
    <main class="page">
      <header class="game-head">
        <h1>設定</h1>
        <p>2248 のゲーム設定</p>
      </header>

      <nav class="toolbar" aria-label="画面移動">
        <a class="btn btn--ghost" href={url("/2248")}>← ゲームに戻る</a>
        <a class="btn btn--ghost" href={url("/")}>ハブ</a>
      </nav>

      <section class="panel">
        <div class="body">
          <For each={SETTINGS}>
            {function (s) { return <SettingRow def={s} />; }}
          </For>
          <p class="settings-note">
            盤面サイズや出現タイルなどの設定は、「設定を適用して新しいゲーム」ボタンで反映されます。テーマ・ネオン発光・斜め接続・2倍ステップ・模様・枠線・アニメーション・サウンドはすぐに反映されます。
          </p>
          <button class="btn btn--primary" type="button" onClick={function () { newGame(); }}>
            設定を適用して新しいゲーム
          </button>
        </div>
      </section>
    </main>
  );
}
