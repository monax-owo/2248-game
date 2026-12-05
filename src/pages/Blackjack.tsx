// ブラックジャック ゲーム画面（ルート: /blackjack）
// ベット→ヒット/スタンド/ダブルダウンでディーラーと対戦する。
// ロジックは src/games/blackjack.ts。
import { createSignal, For, Show } from "solid-js";
import { url } from "../link.js";
import {
  BJ_DIFFICULTIES, BJ_SUITS, BJ_RANK_LABELS, BJ_OUTCOME_TEXT,
  bjIsRed, bjInitial, handValue, startRound, hit, stand,
  canDouble, doubleDown, isGameOver,
} from "../games/blackjack.js";
import type { BjCard, BjState } from "../games/blackjack.js";
import { loadRecord, saveRecord } from "../games/records.js";

export default function Blackjack() {
  const [diffIdx, setDiffIdx] = createSignal(1);
  const diff = () => BJ_DIFFICULTIES[diffIdx()];
  const [state, setState] = createSignal<BjState>(bjInitial(diff()));
  const [bet, setBet] = createSignal(diff().minBet);
  const [message, setMessage] = createSignal("");
  const [best, setBest] = createSignal<Record<string, number>>(
    loadRecord<Record<string, number>>("blackjack", "best", {})
  );

  const s = () => state();
  const over = () => isGameOver(s(), diff());
  const reveal = () => s().phase === "done";

  function noteBest(chips: number): void {
    const id = diff().id;
    if (chips > (best()[id] ?? 0)) {
      const all = { ...best(), [id]: chips };
      setBest(all);
      saveRecord("blackjack", "best", all);
    }
  }

  function apply(next: BjState | null): void {
    if (!next) return;
    setState(next);
    if (next.phase === "done") {
      noteBest(next.chips);
      const gain = next.payout - next.bet;
      setMessage(
        BJ_OUTCOME_TEXT[next.outcome!] +
        (next.payout > 0 ? `　払い戻し ${next.payout}（純増 ${gain >= 0 ? "+" : ""}${gain}）` : "")
      );
      setBet(Math.max(diff().minBet, Math.min(next.bet || diff().minBet, next.chips)));
    } else {
      setMessage("");
    }
  }

  function newGame(idx: number): void {
    setDiffIdx(idx);
    const d = BJ_DIFFICULTIES[idx];
    setState(bjInitial(d));
    setBet(d.minBet);
    setMessage("");
  }

  function onDeal(): void {
    apply(startRound(s(), bet(), diff()));
  }

  function CardView(props: { card: BjCard; hidden?: boolean }) {
    const c = props.card;
    return (
      <span class={"kl-card" + (props.hidden ? " down" : "")}>
        <Show when={!props.hidden} fallback={<span class="kl-back" />}>
          <span class={"kl-face" + (bjIsRed(c.suit) ? " red" : "")}>
            <span class="kl-rank">{BJ_RANK_LABELS[c.rank]}{BJ_SUITS[c.suit]}</span>
            <span class="kl-suit">{BJ_SUITS[c.suit]}</span>
          </span>
        </Show>
      </span>
    );
  }

  return (
    <main class="page">
      <header class="game-head">
        <h1>ブラックジャック</h1>
        <p>21に近づけてディーラーより大きく、超えたら負け。ブラックジャックの配当は3:2</p>
      </header>

      <nav class="toolbar" aria-label="画面移動">
        <a class="btn btn--ghost" href={url("/")}>← ハブ</a>
      </nav>

      <div class="toolbar">
        <div class="seg" role="group" aria-label="難易度">
          <For each={BJ_DIFFICULTIES}>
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
        <button class="btn" type="button" onClick={() => newGame(diffIdx())}>
          チップをリセット
        </button>
      </div>

      <section class="stats cols-4" aria-label="記録">
        <div class="stat"><div class="label">チップ</div><div class="value">{s().chips}</div></div>
        <div class="stat"><div class="label">ベット</div><div class="value">{s().phase === "betting" ? bet() : s().bet}</div></div>
        <div class="stat"><div class="label">ラウンド</div><div class="value">{s().rounds}</div></div>
        <div class="stat"><div class="label">ベストチップ</div><div class="value">{best()[diff().id] ?? diff().startChips}</div></div>
      </section>

      <Show when={message()}>
        <p class="rv-message" role="status">{message()}</p>
      </Show>

      <Show when={over()}>
        <div class="game-banner">
          <div>
            <div class="msg">チップが尽きました… ゲームオーバー</div>
            <div class="sub">ベストチップ {best()[diff().id] ?? diff().startChips} でした。チップをリセットして再挑戦できます。</div>
          </div>
          <div class="spacer" />
          <button class="btn btn--primary" type="button" onClick={() => newGame(diffIdx())}>
            リセットして再開
          </button>
        </div>
      </Show>

      <div class="board-frame bj-board">
        <div class="bj-area">
          <div class="bj-label">
            ディーラー
            <Show when={s().dealer.length > 0}>
              <span class="bj-value">{reveal() ? handValue(s().dealer).total : handValue(s().dealer.slice(0, 1)).total + " + ?"}</span>
            </Show>
          </div>
          <div class="bj-hand">
            <Show when={s().dealer.length > 0} fallback={<span class="bj-empty">ベットして配ってください</span>}>
              <For each={s().dealer}>
                {(card, i) => <CardView card={card} hidden={!reveal() && i() === 1} />}
              </For>
            </Show>
          </div>
        </div>

        <div class="bj-area">
          <div class="bj-label">
            あなた
            <Show when={s().player.length > 0}>
              <span class="bj-value">
                {handValue(s().player).total}
                {handValue(s().player).soft && handValue(s().player).total !== 21 ? "（ソフト）" : ""}
              </span>
            </Show>
          </div>
          <div class="bj-hand">
            <Show when={s().player.length > 0} fallback={<span class="bj-empty">―</span>}>
              <For each={s().player}>
                {(card) => <CardView card={card} />}
              </For>
            </Show>
          </div>
        </div>

        <div class="bj-actions">
          <Show when={s().phase === "player"}>
            <button type="button" class="btn btn--primary" onClick={() => apply(hit(s()))}>ヒット</button>
            <button type="button" class="btn" onClick={() => apply(stand(s()))}>スタンド</button>
            <Show when={canDouble(s())}>
              <button type="button" class="btn" onClick={() => apply(doubleDown(s()))}>ダブルダウン</button>
            </Show>
          </Show>
          <Show when={s().phase !== "player" && !over()}>
            <div class="bj-betrow">
              <span>{s().phase === "done" ? "次のベット:" : "ベット:"}</span>
              <button type="button" class="btn" aria-label="ベットを減らす"
                onClick={() => setBet(Math.max(diff().minBet, bet() - diff().minBet))}>−</button>
              <span class="bj-betamount">{bet()}</span>
              <button type="button" class="btn" aria-label="ベットを増やす"
                onClick={() => setBet(Math.min(s().chips, bet() + diff().minBet))}>＋</button>
              <button type="button" class="btn" onClick={() => setBet(s().chips)}>最大</button>
              <button type="button" class="btn btn--primary" onClick={onDeal}>配る</button>
            </div>
          </Show>
        </div>
      </div>

      <details class="panel">
        <summary>遊び方 <span class="chev">▼</span></summary>
        <div class="body">
          <p>ベット額を決めて「配る」を押すと、あなたとディーラーに2枚ずつ配られます。ディーラーの2枚目は伏せてあります。</p>
          <p>ヒットはもう1枚引く、スタンドは今の合計で勝負、ダブルダウンはベットを倍にして1枚だけ引く勝負手です。合計が21を超えるとバストで負けです。</p>
          <p>ディーラーは合計17（ソフト17を含む）で止まります。A と10点札の組み合わせ＝ブラックジャックは配当3:2です。</p>
          <p>難易度は開始チップと最低ベットで変わります。チップが最低ベットを下回るとゲームオーバーです。ベストチップは難易度ごとに記録されます。</p>
        </div>
      </details>
    </main>
  );
}
