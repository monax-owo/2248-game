// スパイダーソリティア ゲーム画面（ルート: /spider）
// カードをタップして束を選択し、置き先の列をタップする2段階操作。
// 同スートの降順列だけ束で動かせる。ロジックは src/games/spider.ts。
import { createSignal, For, Show } from "solid-js";
import { url } from "../link.js";
import {
  SP_DIFFICULTIES, SP_SUITS, SP_RANK_LABELS, spIsRed, spCardLabel,
  spDeal, spTop, canTakeFrom, moveRun, dealRow, isWon, isStuck,
} from "../games/spider.js";
import type { SpCard, SpState } from "../games/spider.js";
import { loadRecord, saveRecord } from "../games/records.js";

interface Sel { col: number; index: number }
interface SpStats { wins: number; best: number | null }

export default function Spider() {
  const [diffIdx, setDiffIdx] = createSignal(0);
  const diff = () => SP_DIFFICULTIES[diffIdx()];
  const [state, setState] = createSignal<SpState>(spDeal(SP_DIFFICULTIES[0]));
  const [sel, setSel] = createSignal<Sel | null>(null);
  const [message, setMessage] = createSignal("");
  const [records, setRecords] = createSignal<Record<string, SpStats>>(
    loadRecord<Record<string, SpStats>>("spider", "stats", {})
  );

  const won = () => isWon(state());
  const stuck = () => !won() && isStuck(state());
  const myStats = () => records()[diff().id];

  function apply(next: SpState | null, failMsg: string): boolean {
    if (!next) { setMessage(failMsg); return false; }
    setState(next);
    setSel(null);
    setMessage("");
    if (isWon(next)) {
      const id = diff().id;
      const prev = records()[id] ?? { wins: 0, best: null };
      const best = prev.best == null || next.moves < prev.best ? next.moves : prev.best;
      const all = { ...records(), [id]: { wins: prev.wins + 1, best } };
      setRecords(all);
      saveRecord("spider", "stats", all);
    }
    return true;
  }

  function newGame(idx: number): void {
    setDiffIdx(idx);
    setState(spDeal(SP_DIFFICULTIES[idx]));
    setSel(null);
    setMessage("");
  }

  function onCard(col: number, index: number): void {
    if (won()) return;
    const st = state();
    const s = sel();
    if (s && s.col !== col) {
      if (!apply(moveRun(st, s.col, s.index, col), "そこには置けません。")) {
        // 置けなければタップ先を選択し直す
        selectAt(col, index);
      }
      return;
    }
    if (s && s.col === col && s.index === index) { setSel(null); return; }
    selectAt(col, index);
  }

  function selectAt(col: number, index: number): void {
    const st = state();
    const card = st.tableau[col][index];
    if (!card || !card.faceUp) { setSel(null); return; }
    if (canTakeFrom(st, col, index)) {
      setSel({ col, index });
      setMessage("");
    } else {
      // 一緒に動かせるのは末尾からの同スート列だけ。末尾1枚は選べる
      const topIdx = st.tableau[col].length - 1;
      setSel({ col, index: topIdx });
      setMessage("一緒に動かせるのは同じ絵柄の降順列だけです。末尾のカードを選びました。");
    }
  }

  function onSlot(col: number): void {
    if (won()) return;
    const s = sel();
    if (s) apply(moveRun(state(), s.col, s.index, col), "そこには置けません。");
  }

  function onDeal(): void {
    if (won()) return;
    const next = dealRow(state());
    if (next) { setState(next); setSel(null); setMessage(""); }
    else if (state().stock.length === 0) setMessage("配布用の山はもうありません。");
    else setMessage("空の列があると配布できません。先に空列を埋めてください。");
  }

  function CardView(props: { card: SpCard; selected?: boolean }) {
    const c = props.card;
    return (
      <span class={"kl-card" + (c.faceUp ? "" : " down") + (props.selected ? " sel" : "")}>
        <Show when={c.faceUp} fallback={<span class="kl-back" />}>
          <span class={"kl-face" + (spIsRed(c.suit) ? " red" : "")}>
            <span class="kl-rank">{SP_RANK_LABELS[c.rank]}{SP_SUITS[c.suit]}</span>
            <span class="kl-suit">{SP_SUITS[c.suit]}</span>
          </span>
        </Show>
      </span>
    );
  }

  return (
    <main class="page">
      <header class="game-head">
        <h1>スパイダー</h1>
        <p>同じ絵柄で K から A まで並べると回収。8セット全部を回収すればクリア</p>
      </header>

      <nav class="toolbar" aria-label="画面移動">
        <a class="btn btn--ghost" href={url("/")}>← ハブ</a>
      </nav>

      <div class="toolbar">
        <div class="seg" role="group" aria-label="難易度（スート数）">
          <For each={SP_DIFFICULTIES}>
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
        <button class="btn" type="button" disabled={state().stock.length === 0} onClick={onDeal}>
          配布する（残り {state().stock.length} 回）
        </button>
      </div>

      <section class="stats cols-4" aria-label="記録">
        <div class="stat"><div class="label">手数</div><div class="value">{state().moves}</div></div>
        <div class="stat"><div class="label">完成セット</div><div class="value">{state().completed} / 8</div></div>
        <div class="stat"><div class="label">クリア回数</div><div class="value">{myStats()?.wins ?? 0}</div></div>
        <div class="stat"><div class="label">ベスト手数</div><div class="value">{myStats()?.best ?? "―"}</div></div>
      </section>

      <Show when={message()}>
        <p class="rv-message" role="status">{message()}</p>
      </Show>

      <Show when={won()}>
        <div class="game-banner">
          <div>
            <div class="msg">クリア！ {state().moves} 手で8セット全部を回収しました</div>
            <div class="sub">記録はこのブラウザに保存されます。</div>
          </div>
          <div class="spacer" />
          <button class="btn btn--primary" type="button" onClick={() => newGame(diffIdx())}>
            もう一度
          </button>
        </div>
      </Show>

      <Show when={stuck()}>
        <div class="game-banner">
          <div>
            <div class="msg">手詰まりです。動かせる手がありません</div>
            <div class="sub">別の配札で再挑戦しましょう。</div>
          </div>
          <div class="spacer" />
          <button class="btn btn--primary" type="button" onClick={() => newGame(diffIdx())}>
            最初から
          </button>
        </div>
      </Show>

      <div class="board-frame sol-board sp-board">
        <div class="sp-stockrow">
          <span class="sp-done" aria-label="完成セット">
            <For each={Array.from({ length: 8 })}>
              {(_, i) => (
                <span class={"sp-donepip" + (i() < state().completed ? " on" : "")}>K</span>
              )}
            </For>
          </span>
          <span class="spacer" />
          <button
            type="button"
            class="sp-stockbtn"
            disabled={state().stock.length === 0}
            onClick={onDeal}
            aria-label="ストックから各列に1枚配る"
          >
            <For each={state().stock}>
              {() => <span class="sp-stockpile" />}
            </For>
            <span class="sp-stocklabel">配布</span>
          </button>
        </div>

        <div class="sp-tableau">
          <For each={state().tableau}>
            {(pile, col) => (
              <div class="kl-col">
                <Show
                  when={pile.length > 0}
                  fallback={
                    <button
                      type="button"
                      class="kl-slot empty"
                      aria-label={"空の列 " + (col() + 1)}
                      onClick={() => onSlot(col())}
                    />
                  }
                >
                  <For each={pile}>
                    {(card, index) => (
                      <button
                        type="button"
                        class="kl-cardbtn"
                        aria-label={card.faceUp ? spCardLabel(card) : "裏向きのカード"}
                        onClick={() => onCard(col(), index())}
                      >
                        <CardView
                          card={card}
                          selected={sel() != null && sel()!.col === col() && index() >= sel()!.index}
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
          <p>カードをタップで選んで、置きたい列をタップすると移動します。一緒に動かせるのは「同じ絵柄で大きい順に連続した列」だけです。置き先は、数字が1つ大きいカードの上であれば絵柄は問いません。空いた列には何でも置けます。</p>
          <p>同じ絵柄で K から A までそろうと自動で回収されます。右上の山からは各列に1枚ずつ配布できますが、空の列があるときは配布できません。</p>
          <p>難易度は絵柄の種類で変わります。かんたんは1種類、ふつうは2種類、むずかしいは4種類です。</p>
        </div>
      </details>
    </main>
  );
}
