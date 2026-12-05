// クロンダイク・ソリティア ゲーム画面（ルート: /klondike）
// カードをタップして選択し、置き先をタップする2段階操作。
// ダブルタップ（ダブルクリック）で組札へ自動移動。ロジックは src/games/klondike.ts。
import { createSignal, For, Show } from "solid-js";
import { url } from "../link.js";
import {
  KD_DIFFICULTIES, KD_SUITS, KD_RANK_LABELS, isRed, cardLabel,
  deal, drawOrRecycle, canDrawOrRecycle, topOf,
  moveWasteToTableau, moveWasteToFoundation, moveTableauToTableau,
  moveTableauToFoundation, moveFoundationToTableau,
  autoToFoundation, findHint, isStuck, isWon, foundationCount,
} from "../games/klondike.js";
import type { KdCard, KdState } from "../games/klondike.js";
import { loadRecord, saveRecord } from "../games/records.js";

type Sel =
  | { type: "waste" }
  | { type: "tableau"; col: number; index: number }
  | { type: "foundation"; fi: number }
  | null;

interface KdStats { wins: number; best: number | null }

export default function Klondike() {
  const [diffIdx, setDiffIdx] = createSignal(0);
  const diff = () => KD_DIFFICULTIES[diffIdx()];
  const [state, setState] = createSignal<KdState>(deal());
  const [sel, setSel] = createSignal<Sel>(null);
  const [message, setMessage] = createSignal("");
  const [records, setRecords] = createSignal<Record<string, KdStats>>(
    loadRecord<Record<string, KdStats>>("klondike", "stats", {})
  );

  const won = () => isWon(state());
  const stuck = () => !won() && isStuck(state(), diff());
  const myStats = () => records()[diff().id];

  function apply(next: KdState | null, failMsg?: string): boolean {
    if (!next) {
      if (failMsg) setMessage(failMsg);
      return false;
    }
    setState(next);
    setSel(null);
    setMessage("");
    if (isWon(next)) {
      const id = diff().id;
      const prev = records()[id] ?? { wins: 0, best: null };
      const best = prev.best == null || next.moves < prev.best ? next.moves : prev.best;
      const all = { ...records(), [id]: { wins: prev.wins + 1, best } };
      setRecords(all);
      saveRecord("klondike", "stats", all);
    }
    return true;
  }

  function newGame(idx: number): void {
    setDiffIdx(idx);
    setState(deal());
    setSel(null);
    setMessage("");
  }

  function onStock(): void {
    if (won()) return;
    setSel(null);
    const next = drawOrRecycle(state(), diff());
    if (next) { setState(next); setMessage(""); }
    else setMessage("山札はもう回せません。");
  }

  function tryFoundation(from: Sel): boolean {
    if (!from) return false;
    if (from.type === "waste") return apply(moveWasteToFoundation(state()), "組札には置けません。");
    if (from.type === "tableau") {
      const pile = state().tableau[from.col];
      if (from.index !== pile.length - 1) { setMessage("組札へは一番上のカードだけ移せます。"); return false; }
      return apply(moveTableauToFoundation(state(), from.col), "組札には置けません。");
    }
    return false;
  }

  function onWaste(): void {
    if (won()) return;
    const s = sel();
    if (s) { setSel(null); return; }
    if (topOf(state().waste)) setSel({ type: "waste" });
  }

  function onFoundation(fi: number): void {
    if (won()) return;
    const s = sel();
    if (s && s.type !== "foundation") { tryFoundation(s); return; }
    if (s && s.type === "foundation" && s.fi === fi) { setSel(null); return; }
    if (topOf(state().foundations[fi])) setSel({ type: "foundation", fi });
  }

  function onTableauCard(col: number, index: number): void {
    if (won()) return;
    const st = state();
    const pile = st.tableau[col];
    const card = pile[index];
    const s = sel();
    // 選択中なら、この列への移動を試みる（タップしたカードは列の末尾扱い）
    if (s && !(s.type === "tableau" && s.col === col)) {
      attemptMoveToTableau(s, col);
      return;
    }
    if (s && s.type === "tableau" && s.col === col && s.index === index) {
      setSel(null);
      return;
    }
    if (!card.faceUp) {
      if (s) attemptMoveToTableau(s, col);
      return;
    }
    setSel({ type: "tableau", col, index });
    setMessage("");
  }

  function onTableauSlot(col: number): void {
    if (won()) return;
    const s = sel();
    if (s) attemptMoveToTableau(s, col);
  }

  function attemptMoveToTableau(from: NonNullable<Sel>, col: number): void {
    const st = state();
    let next: KdState | null = null;
    if (from.type === "waste") next = moveWasteToTableau(st, col);
    else if (from.type === "tableau") next = moveTableauToTableau(st, from.col, from.index, col);
    else if (from.type === "foundation") next = moveFoundationToTableau(st, from.fi, col);
    if (!apply(next)) {
      // 移動できなければ、タップ先の列のカードを選択し直す
      const pile = st.tableau[col];
      const top = pile.length - 1;
      if (top >= 0 && pile[top].faceUp) setSel({ type: "tableau", col, index: top });
      else setSel(null);
      setMessage("そこには置けません。");
    }
  }

  function onDoubleWaste(): void {
    if (topOf(state().waste)) tryFoundation({ type: "waste" });
  }

  function onDoubleTableau(col: number): void {
    const pile = state().tableau[col];
    if (pile.length) tryFoundation({ type: "tableau", col, index: pile.length - 1 });
  }

  function onHint(): void {
    const hint = findHint(state());
    if (hint) setMessage("ヒント: " + hint.text);
    else if (canDrawOrRecycle(state(), diff())) setMessage("ヒント: 山札をめくってみましょう。");
    else setMessage("ヒント: 動かせる手がありません。");
  }

  function onAuto(): void {
    const { state: next, moved } = autoToFoundation(state());
    if (moved) apply(next);
    else setMessage("今は組札へ移せるカードがありません。");
  }

  function CardView(props: { card: KdCard; selected?: boolean }) {
    const c = props.card;
    return (
      <span class={"kl-card" + (c.faceUp ? "" : " down") + (props.selected ? " sel" : "")}>
        <Show when={c.faceUp} fallback={<span class="kl-back" />}>
          <span class={"kl-face" + (isRed(c.suit) ? " red" : "")}>
            <span class="kl-rank">{KD_RANK_LABELS[c.rank]}{KD_SUITS[c.suit]}</span>
            <span class="kl-suit">{KD_SUITS[c.suit]}</span>
          </span>
        </Show>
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
        <h1>クロンダイク</h1>
        <p>場札は赤黒交互に小さい順、組札は同じ絵柄で A から K へ。全部のカードを組札に集めればクリア</p>
      </header>

      <nav class="toolbar" aria-label="画面移動">
        <a class="btn btn--ghost" href={url("/")}>← ハブ</a>
      </nav>

      <div class="toolbar">
        <div class="seg" role="group" aria-label="難易度">
          <For each={KD_DIFFICULTIES}>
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
        <button class="btn" type="button" onClick={onHint}>ヒント</button>
        <button class="btn" type="button" onClick={onAuto}>組札へ自動</button>
      </div>

      <section class="stats cols-4" aria-label="記録">
        <div class="stat"><div class="label">手数</div><div class="value">{state().moves}</div></div>
        <div class="stat"><div class="label">組札</div><div class="value">{foundationCount(state())} / 52</div></div>
        <div class="stat"><div class="label">クリア回数</div><div class="value">{myStats()?.wins ?? 0}</div></div>
        <div class="stat"><div class="label">ベスト手数</div><div class="value">{myStats()?.best ?? "―"}</div></div>
      </section>

      <Show when={message()}>
        <p class="rv-message" role="status">{message()}</p>
      </Show>

      <Show when={won()}>
        <div class="game-banner">
          <div>
            <div class="msg">クリア！ {state().moves} 手で全部のカードを組札に集めました</div>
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

      <div class="board-frame sol-board">
        <div class="kl-top">
          <button
            type="button"
            class="kl-pilebtn"
            aria-label={state().stock.length ? "山札をめくる" : "捨て札を山札に戻す"}
            onClick={onStock}
          >
            <Show
              when={state().stock.length > 0}
              fallback={
                <span class={"kl-slot" + (canDrawOrRecycle(state(), diff()) ? " recycle" : "")}>
                  {canDrawOrRecycle(state(), diff()) ? "↻" : ""}
                </span>
              }
            >
              <span class="kl-card down stock">
                <span class="kl-back" />
                <span class="kl-count">{state().stock.length}</span>
              </span>
            </Show>
          </button>
          <button
            type="button"
            class="kl-pilebtn"
            aria-label="捨て札"
            onClick={onWaste}
            onDblClick={onDoubleWaste}
          >
            <Show when={topOf(state().waste)} fallback={<span class="kl-slot" />}>
              <CardView card={topOf(state().waste)!} selected={sel()?.type === "waste"} />
            </Show>
          </button>
          <span class="kl-gap" />
          <For each={state().foundations}>
            {(pile, fi) => (
              <button
                type="button"
                class="kl-pilebtn"
                aria-label={"組札 " + (fi() + 1)}
                onClick={() => onFoundation(fi())}
              >
                <Show when={topOf(pile)} fallback={<span class="kl-slot ace">A</span>}>
                  <CardView
                    card={topOf(pile)!}
                    selected={sel()?.type === "foundation" && (sel() as { fi: number }).fi === fi()}
                  />
                </Show>
              </button>
            )}
          </For>
        </div>

        <div class="kl-tableau">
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
                        aria-label={card.faceUp ? cardLabel(card) : "裏向きのカード"}
                        onClick={() => onTableauCard(col(), index())}
                        onDblClick={() => { if (index() === pile.length - 1) onDoubleTableau(col()); }}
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
          <p>カードをタップで選んで、置きたい場所をタップすると移動します。場札の表向きのカードは、下に続く束ごと選べます。ダブルタップで組札へ自動で移します。</p>
          <p>場札には赤と黒を交互に、大きい数字から小さい数字へ重ねます。空いた列には K だけ置けます。組札は同じ絵柄で A から K の順に積みます。</p>
          <p>難易度は山札のめくり方で変わります。かんたんは1枚めくり、ふつうは3枚めくり、むずかしいは3枚めくりで捨て札を山札に戻せる回数が3回までです。</p>
        </div>
      </details>
    </main>
  );
}
