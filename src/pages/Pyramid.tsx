// ピラミッドソリティア ゲーム画面（ルート: /pyramid）
// 露出しているカードをタップで選び、合計13になる相手をタップして取り除く。
// K は選んでもう一度タップすると単独で取り除ける。ロジックは src/games/pyramid.ts。
import { createSignal, For, Show } from "solid-js";
import { url } from "../link.js";
import {
  PY_DIFFICULTIES, PY_SUITS, PY_RANK_LABELS, PY_ROWS,
  pyIsRed, pyCardLabel, pyDeal, pyIndex, isExposed, wasteTop,
  removeKing, removePair, drawStock, canRecycle, recycle,
  remaining, isWon, isStuck,
} from "../games/pyramid.js";
import type { PyCard, PyLoc, PyState } from "../games/pyramid.js";
import { loadRecord, saveRecord } from "../games/records.js";

interface PyStats { wins: number; best: number | null }

export default function Pyramid() {
  const [diffIdx, setDiffIdx] = createSignal(1);
  const diff = () => PY_DIFFICULTIES[diffIdx()];
  const [state, setState] = createSignal<PyState>(pyDeal());
  const [sel, setSel] = createSignal<PyLoc | null>(null);
  const [message, setMessage] = createSignal("");
  const [records, setRecords] = createSignal<Record<string, PyStats>>(
    loadRecord<Record<string, PyStats>>("pyramid", "stats", {})
  );

  const won = () => isWon(state());
  const stuck = () => isStuck(state(), diff());
  const myStats = () => records()[diff().id];
  const recyclesLeft = () => {
    const m = diff().maxRecycles;
    return m === Infinity ? "∞" : String(Math.max(0, m - state().recyclesUsed));
  };

  function apply(next: PyState | null, failMsg?: string): boolean {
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
      saveRecord("pyramid", "stats", all);
    }
    return true;
  }

  function newGame(idx: number): void {
    setDiffIdx(idx);
    setState(pyDeal());
    setSel(null);
    setMessage("");
  }

  function sameLoc(a: PyLoc, b: PyLoc): boolean {
    if (a.type !== b.type) return false;
    return a.type === "waste" || (a as { index: number }).index === (b as { index: number }).index;
  }

  function onCard(loc: PyLoc): void {
    if (won()) return;
    const st = state();
    const s = sel();
    if (s && sameLoc(s, loc)) {
      // 同じカードを再タップ: K なら単独で取り除く、それ以外は選択解除
      const card = loc.type === "waste" ? wasteTop(st) : st.pyramid[(loc as { index: number }).index];
      if (card && card.rank === 13) apply(removeKing(st, loc), "取り除けません。");
      else setSel(null);
      return;
    }
    if (s) {
      if (apply(removePair(st, s, loc))) return;
      // ペアにできなければ、タップ先が使えるカードなら選び直す
      const ok = loc.type === "waste" ? wasteTop(st) != null : isExposed(st, (loc as { index: number }).index);
      setSel(ok ? loc : null);
      setMessage("合計13になるペアではありません。");
      return;
    }
    const ok = loc.type === "waste" ? wasteTop(st) != null : isExposed(st, (loc as { index: number }).index);
    if (ok) {
      setSel(loc);
      setMessage("");
    } else {
      setMessage("そのカードはまだ覆われています。");
    }
  }

  function onStock(): void {
    if (won()) return;
    setSel(null);
    const st = state();
    if (st.stock.length > 0) {
      apply(drawStock(st));
    } else if (canRecycle(st, diff())) {
      apply(recycle(st, diff()));
      setMessage("捨て札を山札に戻しました。");
    } else {
      setMessage("山札はもう回せません。");
    }
  }

  function CardView(props: { card: PyCard; selected?: boolean; covered?: boolean }) {
    const c = props.card;
    return (
      <span class={"kl-card" + (props.selected ? " sel" : "") + (props.covered ? " py-covered" : "")}>
        <span class={"kl-face" + (pyIsRed(c.suit) ? " red" : "")}>
          <span class="kl-rank">{PY_RANK_LABELS[c.rank]}{PY_SUITS[c.suit]}</span>
          <span class="kl-suit">{PY_SUITS[c.suit]}</span>
        </span>
      </span>
    );
  }

  const isSel = (loc: PyLoc) => {
    const s = sel();
    return s != null && sameLoc(s, loc);
  };

  return (
    <main class="page">
      <header class="game-head">
        <h1>ピラミッド</h1>
        <p>合計13になるペアを取り除き、ピラミッドを全部崩す。K は単独で取り除ける</p>
      </header>

      <nav class="toolbar" aria-label="画面移動">
        <a class="btn btn--ghost" href={url("/")}>← ハブ</a>
      </nav>

      <div class="toolbar">
        <div class="seg" role="group" aria-label="難易度">
          <For each={PY_DIFFICULTIES}>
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
        <div class="stat"><div class="label">残り</div><div class="value">{remaining(state())} / 28</div></div>
        <div class="stat"><div class="label">手数</div><div class="value">{state().moves}</div></div>
        <div class="stat"><div class="label">クリア回数</div><div class="value">{myStats()?.wins ?? 0}</div></div>
        <div class="stat"><div class="label">ベスト手数</div><div class="value">{myStats()?.best ?? "―"}</div></div>
      </section>

      <Show when={message()}>
        <p class="rv-message" role="status">{message()}</p>
      </Show>

      <Show when={won()}>
        <div class="game-banner">
          <div>
            <div class="msg">クリア！ {state().moves} 手でピラミッドを全部崩しました</div>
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
            <div class="msg">手詰まりです。取り除けるペアがありません</div>
            <div class="sub">あと {remaining(state())} 枚残っていました。別の配札で再挑戦しましょう。</div>
          </div>
          <div class="spacer" />
          <button class="btn btn--primary" type="button" onClick={() => newGame(diffIdx())}>
            最初から
          </button>
        </div>
      </Show>

      <div class="board-frame py-board">
        <div class="py-piles">
          <button
            type="button"
            class="kl-pilebtn"
            aria-label={state().stock.length ? "山札をめくる" : "捨て札を山札に戻す"}
            onClick={onStock}
          >
            <Show
              when={state().stock.length > 0}
              fallback={
                <span class={"kl-slot" + (canRecycle(state(), diff()) ? " recycle" : "")}>
                  {canRecycle(state(), diff()) ? "↻" : ""}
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
            aria-label="捨て札の一番上"
            onClick={() => onCard({ type: "waste" })}
          >
            <Show when={wasteTop(state())} fallback={<span class="kl-slot" />}>
              <CardView card={wasteTop(state())!} selected={isSel({ type: "waste" })} />
            </Show>
          </button>
          <span class="py-recycle">リサイクル残り {recyclesLeft()}</span>
        </div>

        <div class="pyramid">
          <For each={Array.from({ length: PY_ROWS }, (_, r) => r)}>
            {(row) => (
              <div class="py-row">
                <For each={Array.from({ length: row + 1 }, (_, p) => p)}>
                  {(pos) => {
                    const idx = pyIndex(row, pos);
                    const card = state().pyramid[idx];
                    return (
                      <Show when={card} fallback={<span class="py-blank" />}>
                        <button
                          type="button"
                          class="py-cardbtn"
                          aria-label={pyCardLabel(card!) + (isExposed(state(), idx) ? "" : "（覆われている）")}
                          onClick={() => onCard({ type: "pyramid", index: idx })}
                        >
                          <CardView
                            card={card!}
                            selected={isSel({ type: "pyramid", index: idx })}
                            covered={!isExposed(state(), idx)}
                          />
                        </button>
                      </Show>
                    );
                  }}
                </For>
              </div>
            )}
          </For>
        </div>
      </div>

      <details class="panel">
        <summary>遊び方 <span class="chev">▼</span></summary>
        <div class="body">
          <p>下の段のカードに覆われていないカードだけが使えます。使えるカードをタップで選び、合計が13になる相手をタップすると2枚とも取り除けます（A=1、J=11、Q=12）。</p>
          <p>K（13）は単独で取り除けます。選んでもう一度タップしてください。山札をタップすると1枚めくって捨て札に置き、その一番上も使えます。</p>
          <p>山札が尽きたら、難易度で決まった回数だけ捨て札を山札に戻せます（かんたんは無制限）。ピラミッドの28枚を全部取り除けばクリアです。</p>
        </div>
      </details>
    </main>
  );
}
