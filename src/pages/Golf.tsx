// ゴルフソリティア ゲーム画面（ルート: /golf）
// 列の一番上をタップすると、捨て札の ±1 なら重ねられる。
// ロジックは src/games/golf.ts。
import { createSignal, For, Show } from "solid-js";
import { url } from "../link.js";
import {
  GF_DIFFICULTIES, GF_SUITS, GF_RANK_LABELS, GF_TABLEAU_TOTAL,
  gfIsRed, gfCardLabel, gfDeal, topOf, wasteTop, canPlayOn,
  playFromColumn, drawStock, clearedCount, isWon, isStuck,
} from "../games/golf.js";
import type { GfCard, GfState } from "../games/golf.js";
import { loadRecord, saveRecord } from "../games/records.js";

interface GfStats { wins: number; best: number }

export default function Golf() {
  const [diffIdx, setDiffIdx] = createSignal(1);
  const diff = () => GF_DIFFICULTIES[diffIdx()];
  const [state, setState] = createSignal<GfState>(gfDeal(diff()));
  const [message, setMessage] = createSignal("");
  const [records, setRecords] = createSignal<Record<string, GfStats>>(
    loadRecord<Record<string, GfStats>>("golf", "stats", {})
  );

  const won = () => isWon(state());
  const stuck = () => isStuck(state(), diff());
  const myStats = () => records()[diff().id];

  function noteRecord(finished: GfState): void {
    const cleared = clearedCount(finished);
    const id = diff().id;
    const prev = records()[id] ?? { wins: 0, best: 0 };
    const next: GfStats = {
      wins: prev.wins + (isWon(finished) ? 1 : 0),
      best: Math.max(prev.best, cleared),
    };
    if (next.wins !== prev.wins || next.best !== prev.best) {
      const all = { ...records(), [id]: next };
      setRecords(all);
      saveRecord("golf", "stats", all);
    }
  }

  function apply(next: GfState | null, failMsg?: string): void {
    if (!next) {
      if (failMsg) setMessage(failMsg);
      return;
    }
    setState(next);
    setMessage("");
    if (isWon(next) || isStuck(next, diff())) noteRecord(next);
  }

  function newGame(idx: number): void {
    setDiffIdx(idx);
    setState(gfDeal(GF_DIFFICULTIES[idx]));
    setMessage("");
  }

  function onColumn(col: number): void {
    if (won()) return;
    const card = topOf(state().tableau[col]);
    if (!card) return;
    if (!wasteTop(state())) {
      setMessage("まず山札をめくってください。");
      return;
    }
    apply(
      playFromColumn(state(), col, diff()),
      `${gfCardLabel(card)} は今の捨て札には重ねられません（±1 のランクだけ）。`
    );
  }

  function onStock(): void {
    if (won()) return;
    apply(drawStock(state()), "山札はもうありません。");
  }

  function CardView(props: { card: GfCard; playable?: boolean }) {
    const c = props.card;
    return (
      <span class={"kl-card" + (props.playable ? " sel" : "")}>
        <span class={"kl-face" + (gfIsRed(c.suit) ? " red" : "")}>
          <span class="kl-rank">{GF_RANK_LABELS[c.rank]}{GF_SUITS[c.suit]}</span>
          <span class="kl-suit">{GF_SUITS[c.suit]}</span>
        </span>
      </span>
    );
  }

  return (
    <main class="page">
      <header class="game-head">
        <h1>ゴルフ</h1>
        <p>場札を捨て札の ±1 のランクで重ねていき、全部はけるか挑戦するソリティア</p>
      </header>

      <nav class="toolbar" aria-label="画面移動">
        <a class="btn btn--ghost" href={url("/")}>← ハブ</a>
      </nav>

      <div class="toolbar">
        <div class="seg" role="group" aria-label="難易度">
          <For each={GF_DIFFICULTIES}>
            {(d, i) => (
              <button
                type="button"
                data-diff={i()}
                aria-pressed={diffIdx() === i() ? "true" : "false"}
                onClick={() => { if (diffIdx() !== i()) newGame(i()); }}
              >
                {d.label}
              </button>
            )}
          </For>
        </div>
        <button class="btn btn--primary" type="button" onClick={() => newGame(diffIdx())}>
          最初から
        </button>
      </div>

      <section class="stats cols-4" aria-label="記録">
        <div class="stat"><div class="label">はけた枚数</div><div class="value">{clearedCount(state())} / {GF_TABLEAU_TOTAL}</div></div>
        <div class="stat"><div class="label">山札</div><div class="value">{state().stock.length}</div></div>
        <div class="stat"><div class="label">全消し回数</div><div class="value">{myStats()?.wins ?? 0}</div></div>
        <div class="stat"><div class="label">ベスト枚数</div><div class="value">{myStats()?.best ?? 0}</div></div>
      </section>

      <Show when={message()}>
        <p class="rv-message" role="status">{message()}</p>
      </Show>

      <Show when={won()}>
        <div class="game-banner">
          <div>
            <div class="msg">全消しクリア！ {state().moves} 手ではけ切りました</div>
            <div class="sub">記録はこのブラウザに保存されます。</div>
          </div>
          <div class="spacer" />
          <button class="btn btn--primary" type="button" onClick={() => newGame(diffIdx())}>
            もう一度
          </button>
        </div>
      </Show>

      <Show when={!won() && stuck()}>
        <div class="game-banner">
          <div>
            <div class="msg">手詰まりです。{clearedCount(state())} 枚はけました</div>
            <div class="sub">山札が尽き、重ねられるカードもありません。別の配札で再挑戦しましょう。</div>
          </div>
          <div class="spacer" />
          <button class="btn btn--primary" type="button" onClick={() => newGame(diffIdx())}>
            最初から
          </button>
        </div>
      </Show>

      <div class="board-frame gf-board">
        <div class="gf-piles">
          <button
            type="button"
            class="kl-pilebtn"
            aria-label="山札をめくる"
            onClick={onStock}
          >
            <Show when={state().stock.length > 0} fallback={<span class="kl-slot" />}>
              <span class="kl-card down stock">
                <span class="kl-back" />
                <span class="kl-count">{state().stock.length}</span>
              </span>
            </Show>
          </button>
          <div class="gf-waste">
            <Show when={wasteTop(state())} fallback={<span class="kl-slot">捨て札</span>}>
              <CardView card={wasteTop(state())!} />
            </Show>
          </div>
          <span class="gf-note">
            {diff().wrap ? "K と A はつながります" : "K と A はつながりません"}（山札 {diff().stockCount} 枚）
          </span>
        </div>

        <div class="kl-tableau">
          <For each={state().tableau}>
            {(pile, col) => (
              <div class="kl-col">
                <Show
                  when={pile.length > 0}
                  fallback={<span class="kl-slot empty" />}
                >
                  <For each={pile}>
                    {(card, index) => (
                      <button
                        type="button"
                        class="kl-cardbtn"
                        aria-label={gfCardLabel(card) + (index() === pile.length - 1 ? "" : "（下のカード）")}
                        onClick={() => { if (index() === pile.length - 1) onColumn(col()); }}
                      >
                        <CardView
                          card={card}
                          playable={
                            index() === pile.length - 1 &&
                            !won() &&
                            canPlayOn(card, state(), diff())
                          }
                        />
                      </button>
                    )}
                  </For>
                </Show>
              </div>
            )}
          </For>
        </div>
      </div>

      <details class="panel">
        <summary>遊び方 <span class="chev">▼</span></summary>
        <div class="body">
          <p>まず山札をタップして1枚めくり、捨て札を作ります。各列の一番上のカードは、捨て札とランクが ±1 のときだけタップで重ねられます。重ねられるカードは枠で光ります。</p>
          <p>スート（絵柄）は関係ありません。山札をめくるタイミングが勝負どころです。場札35枚を全部はければクリアです。</p>
          <p>難易度は K と A のつながり（ラップ）と山札の枚数で変わります。かんたんは Q→K→A→2 のようにつなげられます。</p>
        </div>
      </details>
    </main>
  );
}
