// フリーセル ゲーム画面（ルート: /freecell）
// カードをタップして選択し、置き先をタップする2段階操作。
// ダブルタップでホームセルへ自動移動。ロジックは src/games/freecell.ts。
import { createSignal, For, Show } from "solid-js";
import { url } from "../link.js";
import {
  FC_DIFFICULTIES, FC_SUITS, FC_RANK_LABELS, fcIsRed, fcCardLabel,
  fcDeal, fcTop, maxMoveCount, moveTableauToFreecell, moveFreecellToTableau,
  moveFreecellToFoundation, moveTableauToTableau, moveTableauToFoundation,
  moveFoundationToTableau, fcAutoToFoundation, isWon, isStuck, homeCount,
} from "../games/freecell.js";
import type { FcCard, FcState } from "../games/freecell.js";
import { loadRecord, saveRecord } from "../games/records.js";

type Sel =
  | { type: "freecell"; slot: number }
  | { type: "tableau"; col: number; index: number }
  | { type: "foundation"; fi: number }
  | null;

interface FcStats { wins: number; best: number | null }

export default function FreeCell() {
  const [diffIdx, setDiffIdx] = createSignal(0);
  const diff = () => FC_DIFFICULTIES[diffIdx()];
  const [state, setState] = createSignal<FcState>(fcDeal());
  const [sel, setSel] = createSignal<Sel>(null);
  const [message, setMessage] = createSignal("");
  const [records, setRecords] = createSignal<Record<string, FcStats>>(
    loadRecord<Record<string, FcStats>>("freecell", "stats", {})
  );

  const won = () => isWon(state());
  const stuck = () => !won() && isStuck(state(), diff());
  const myStats = () => records()[diff().id];
  const capacity = () => maxMoveCount(state(), diff());

  function apply(next: FcState | null, failMsg: string): boolean {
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
      saveRecord("freecell", "stats", all);
    }
    return true;
  }

  function newGame(idx: number): void {
    setDiffIdx(idx);
    setState(fcDeal());
    setSel(null);
    setMessage("");
  }

  function tryFoundation(from: NonNullable<Sel>): boolean {
    if (from.type === "freecell") {
      return apply(moveFreecellToFoundation(state(), from.slot), "ホームセルには置けません。");
    }
    if (from.type === "tableau") {
      const pile = state().tableau[from.col];
      if (from.index !== pile.length - 1) {
        setMessage("ホームセルへは一番上のカードだけ移せます。");
        return false;
      }
      return apply(moveTableauToFoundation(state(), from.col), "ホームセルには置けません。");
    }
    return false;
  }

  function attemptToTableau(from: NonNullable<Sel>, col: number): void {
    const st = state();
    let next: FcState | null = null;
    if (from.type === "freecell") next = moveFreecellToTableau(st, from.slot, col);
    else if (from.type === "tableau") next = moveTableauToTableau(st, from.col, from.index, col, diff());
    else if (from.type === "foundation") next = moveFoundationToTableau(st, from.fi, col);
    if (!apply(next, "そこには置けません。")) {
      const pile = st.tableau[col];
      if (pile.length) setSel({ type: "tableau", col, index: pile.length - 1 });
      else setSel(null);
    }
  }

  function onFreecell(slot: number): void {
    if (won()) return;
    if (slot >= diff().freeCells) {
      setMessage("この難易度ではそのフリーセルは使えません。");
      return;
    }
    const s = sel();
    const card = state().freecells[slot];
    if (s && s.type === "tableau") {
      // 場札の末尾カードをフリーセルへ
      const pile = state().tableau[s.col];
      if (s.index === pile.length - 1) {
        if (apply(moveTableauToFreecell(state(), s.col, diff()), "フリーセルに空きがありません。")) return;
      }
      setSel(null);
      return;
    }
    if (s && s.type === "freecell" && s.slot === slot) { setSel(null); return; }
    if (card) { setSel({ type: "freecell", slot }); setMessage(""); }
    else setSel(null);
  }

  function onFoundation(fi: number): void {
    if (won()) return;
    const s = sel();
    if (s && s.type !== "foundation") { tryFoundation(s); return; }
    if (s && s.type === "foundation" && s.fi === fi) { setSel(null); return; }
    if (fcTop(state().foundations[fi])) setSel({ type: "foundation", fi });
  }

  function onTableauCard(col: number, index: number): void {
    if (won()) return;
    const s = sel();
    if (s && !(s.type === "tableau" && s.col === col)) {
      attemptToTableau(s, col);
      return;
    }
    if (s && s.type === "tableau" && s.col === col && s.index === index) {
      setSel(null);
      return;
    }
    setSel({ type: "tableau", col, index });
    setMessage("");
  }

  function onTableauSlot(col: number): void {
    if (won()) return;
    const s = sel();
    if (s) attemptToTableau(s, col);
  }

  function onAuto(): void {
    const { state: next, moved } = fcAutoToFoundation(state());
    if (moved) apply(next, "");
    else setMessage("今はホームセルへ移せるカードがありません。");
  }

  function CardView(props: { card: FcCard; selected?: boolean }) {
    const c = props.card;
    return (
      <span class={"kl-card" + (props.selected ? " sel" : "")}>
        <span class={"kl-face" + (fcIsRed(c.suit) ? " red" : "")}>
          <span class="kl-rank">{FC_RANK_LABELS[c.rank]}{FC_SUITS[c.suit]}</span>
          <span class="kl-suit">{FC_SUITS[c.suit]}</span>
        </span>
      </span>
    );
  }

  const selTableau = () => {
    const s = sel();
    return s && s.type === "tableau" ? s : null;
  };

  return (
    <main class="page">
      <header class="game-head">
        <h1>フリーセル</h1>
        <p>フリーセルを作業場にして場札を並べ替え、ホームセルに A から K を集める</p>
      </header>

      <nav class="toolbar" aria-label="画面移動">
        <a class="btn btn--ghost" href={url("/")}>← ハブ</a>
      </nav>

      <div class="toolbar">
        <div class="seg" role="group" aria-label="難易度（使えるフリーセルの数）">
          <For each={FC_DIFFICULTIES}>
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
        <button class="btn" type="button" onClick={onAuto}>ホームへ自動</button>
      </div>

      <section class="stats cols-4" aria-label="記録">
        <div class="stat"><div class="label">手数</div><div class="value">{state().moves}</div></div>
        <div class="stat"><div class="label">ホーム</div><div class="value">{homeCount(state())} / 52</div></div>
        <div class="stat"><div class="label">同時移動</div><div class="value">最大 {capacity()} 枚</div></div>
        <div class="stat"><div class="label">ベスト手数</div><div class="value">{myStats()?.best ?? "―"}</div></div>
      </section>

      <Show when={message()}>
        <p class="rv-message" role="status">{message()}</p>
      </Show>

      <Show when={won()}>
        <div class="game-banner">
          <div>
            <div class="msg">クリア！ {state().moves} 手で全部のカードをホームセルに集めました</div>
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

      <div class="board-frame sol-board fc-board">
        <div class="fc-top">
          <For each={state().freecells}>
            {(cellCard, slot) => (
              <button
                type="button"
                class="kl-pilebtn"
                aria-label={
                  slot() >= diff().freeCells
                    ? "使えないフリーセル"
                    : cellCard ? "フリーセルの " + fcCardLabel(cellCard) : "フリーセル（空き）"
                }
                onClick={() => onFreecell(slot())}
                onDblClick={() => { if (cellCard) tryFoundation({ type: "freecell", slot: slot() }); }}
              >
                <Show
                  when={slot() < diff().freeCells}
                  fallback={<span class="kl-slot blocked">×</span>}
                >
                  <Show when={cellCard} fallback={<span class="kl-slot free">F</span>}>
                    <CardView
                      card={cellCard!}
                      selected={sel()?.type === "freecell" && (sel() as { slot: number }).slot === slot()}
                    />
                  </Show>
                </Show>
              </button>
            )}
          </For>
          <For each={state().foundations}>
            {(pile, fi) => (
              <button
                type="button"
                class="kl-pilebtn"
                aria-label={"ホームセル " + (fi() + 1)}
                onClick={() => onFoundation(fi())}
              >
                <Show when={fcTop(pile)} fallback={<span class="kl-slot ace">A</span>}>
                  <CardView
                    card={fcTop(pile)!}
                    selected={sel()?.type === "foundation" && (sel() as { fi: number }).fi === fi()}
                  />
                </Show>
              </button>
            )}
          </For>
        </div>

        <div class="fc-tableau">
          <For each={state().tableau}>
            {(pile, col) => (
              <div class="kl-col">
                <Show
                  when={pile.length > 0}
                  fallback={
                    <button
                      type="button"
                      class="kl-slot empty"
                      aria-label={"空の場札列 " + (col() + 1)}
                      onClick={() => onTableauSlot(col())}
                    />
                  }
                >
                  <For each={pile}>
                    {(card, index) => (
                      <button
                        type="button"
                        class="kl-cardbtn"
                        aria-label={fcCardLabel(card)}
                        onClick={() => onTableauCard(col(), index())}
                        onDblClick={() => {
                          if (index() === pile.length - 1) {
                            tryFoundation({ type: "tableau", col: col(), index: index() });
                          }
                        }}
                      >
                        <CardView
                          card={card}
                          selected={
                            selTableau() != null &&
                            selTableau()!.col === col() &&
                            index() >= selTableau()!.index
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
          <p>カードをタップで選んで、置きたい場所をタップすると移動します。場札には赤と黒を交互に大きい順から小さい順へ重ねます。空いた列には何でも置けます。</p>
          <p>フリーセルにはカードを1枚だけ仮置きできます。一度に動かせる列の枚数は「(1 + 空いているフリーセル) × 2^(空いている列)」で決まり、ステータスの「同時移動」に表示されます。</p>
          <p>難易度は使えるフリーセルの数で変わります。かんたんは4つ、ふつうは3つ、むずかしいは2つだけ使えます。</p>
        </div>
      </details>
    </main>
  );
}
