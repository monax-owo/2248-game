// バックギャモン ゲーム画面（ルート: /backgammon）
// 駒をタップで選び、移動先をタップする2段階操作。CPU対戦。
// ロジックは src/games/backgammon.ts。
import { createSignal, For, Show, onCleanup } from "solid-js";
import { url } from "../link.js";
import {
  BG_DIFFICULTIES, bgInitial, rollDice, legalSequences, applyMove,
  chooseCpuSequence, isWon, pipCount,
} from "../games/backgammon.js";
import type { BgMove, BgState } from "../games/backgammon.js";
import { loadRecord, saveRecord } from "../games/records.js";

interface BgStats { wins: number; losses: number }
type Phase = "roll" | "moving" | "cpu" | "over";

const sameMove = (a: BgMove, b: BgMove) =>
  a.from === b.from && a.to === b.to && a.die === b.die;

export default function Backgammon() {
  const [diffIdx, setDiffIdx] = createSignal(1);
  const diff = () => BG_DIFFICULTIES[diffIdx()];
  const [state, setState] = createSignal<BgState>(bgInitial());
  const [phase, setPhase] = createSignal<Phase>("roll");
  const [dice, setDice] = createSignal<[number, number] | null>(null);
  const [seqs, setSeqs] = createSignal<BgMove[][]>([]);
  const [prefix, setPrefix] = createSignal<BgMove[]>([]);
  const [selFrom, setSelFrom] = createSignal<number | "bar" | null>(null);
  const [message, setMessage] = createSignal("サイコロを振ってください。");
  const [records, setRecords] = createSignal<Record<string, BgStats>>(
    loadRecord<Record<string, BgStats>>("backgammon", "stats", {})
  );
  let turnToken = 0;

  const myStats = () => records()[diff().id];

  /** 現在の prefix に続く合法手（重複なし） */
  function nextMoves(): BgMove[] {
    const pre = prefix();
    const out: BgMove[] = [];
    for (const seq of seqs()) {
      if (seq.length <= pre.length) continue;
      let match = true;
      for (let i = 0; i < pre.length; i++) {
        if (!sameMove(seq[i], pre[i])) { match = false; break; }
      }
      if (!match) continue;
      const m = seq[pre.length];
      if (!out.some((x) => sameMove(x, m))) out.push(m);
    }
    return out;
  }

  const destsFor = (from: number | "bar") =>
    nextMoves().filter((m) => m.from === from);

  function noteResult(playerWon: boolean): void {
    const id = diff().id;
    const prev = records()[id] ?? { wins: 0, losses: 0 };
    const next = playerWon
      ? { wins: prev.wins + 1, losses: prev.losses }
      : { wins: prev.wins, losses: prev.losses + 1 };
    const all = { ...records(), [id]: next };
    setRecords(all);
    saveRecord("backgammon", "stats", all);
  }

  function finishIfWon(s: BgState): boolean {
    if (isWon(s, "player")) {
      setPhase("over");
      setMessage("あなたの勝ち！ 15枚すべて上がりました。");
      noteResult(true);
      return true;
    }
    if (isWon(s, "cpu")) {
      setPhase("over");
      setMessage("CPUの勝ち… 15枚すべて上がられました。");
      noteResult(false);
      return true;
    }
    return false;
  }

  function onRoll(): void {
    if (phase() !== "roll") return;
    const d = rollDice();
    setDice(d);
    const legal = legalSequences(state(), "player", d);
    setSeqs(legal);
    setPrefix([]);
    setSelFrom(null);
    if (legal.every((seq) => seq.length === 0)) {
      setMessage(`出目は ${d[0]} と ${d[1]}。動ける手がありません… CPUの番です。`);
      setPhase("cpu");
      scheduleCpu();
      return;
    }
    setPhase("moving");
    setMessage(`出目は ${d[0]} と ${d[1]}。動かす駒を選んでください。`);
  }

  function endPlayerTurn(): void {
    setSelFrom(null);
    if (finishIfWon(state())) return;
    setPhase("cpu");
    setMessage("CPUの番です。");
    scheduleCpu();
  }

  function scheduleCpu(): void {
    const token = ++turnToken;
    setTimeout(() => { if (token === turnToken) cpuTurn(token); }, 700);
  }

  function cpuTurn(token: number): void {
    if (finishIfWon(state())) return;
    const d = rollDice();
    setDice(d);
    const seq = chooseCpuSequence(state(), d, diff().cpuLevel);
    if (seq.length === 0) {
      setMessage(`CPUの出目は ${d[0]} と ${d[1]}。動ける手がありません。あなたの番です。`);
      setPhase("roll");
      return;
    }
    setMessage(`CPUの出目は ${d[0]} と ${d[1]}。`);
    // 1手ずつアニメーションする
    let i = 0;
    const step = () => {
      if (token !== turnToken) return;
      if (i >= seq.length) {
        if (finishIfWon(state())) return;
        setPhase("roll");
        setDice(null);
        setMessage("あなたの番です。サイコロを振ってください。");
        return;
      }
      setState((s) => applyMove(s, "cpu", seq[i]));
      i++;
      setTimeout(step, 480);
    };
    setTimeout(step, 480);
  }

  function onPointClick(idx: number): void {
    if (phase() !== "moving") return;
    const sel = selFrom();
    // 移動先としてクリック
    if (sel !== null) {
      const move = destsFor(sel).find((m) => m.to === idx);
      if (move) {
        doMove(move);
        return;
      }
    }
    // 自分の駒があるポイントを選択
    if (destsFor(idx).length > 0) {
      setSelFrom(sel === idx ? null : idx);
    } else if (state().points[idx].owner === "player") {
      setMessage("その駒は今の出目では動かせません。");
    }
  }

  function onBarClick(): void {
    if (phase() !== "moving") return;
    if (destsFor("bar").length > 0) {
      setSelFrom(selFrom() === "bar" ? null : "bar");
    }
  }

  function onOffClick(): void {
    if (phase() !== "moving") return;
    const sel = selFrom();
    if (sel === null) return;
    const move = destsFor(sel).find((m) => m.to === "off");
    if (move) doMove(move);
  }

  function doMove(move: BgMove): void {
    const next = applyMove(state(), "player", move);
    setState(next);
    const newPrefix = [...prefix(), move];
    setPrefix(newPrefix);
    setSelFrom(null);
    if (finishIfWon(next)) return;
    // まだ続けられる合法手があるか
    const rest = seqs().filter((seq) =>
      seq.length > newPrefix.length &&
      newPrefix.every((p, i) => sameMove(seq[i], p))
    );
    if (rest.length === 0) {
      endPlayerTurn();
    } else {
      const left = seqs().find((seq) =>
        newPrefix.every((p, i) => sameMove(seq[i], p)))!.length - newPrefix.length;
      setMessage(`あと ${left} 手動かせます。`);
    }
  }

  function newGame(idx: number): void {
    turnToken++;
    setDiffIdx(idx);
    setState(bgInitial());
    setPhase("roll");
    setDice(null);
    setSeqs([]);
    setPrefix([]);
    setSelFrom(null);
    setMessage("サイコロを振ってください。");
  }

  onCleanup(() => { turnToken++; });

  function PointCell(props: { idx: number; bottom: boolean }) {
    const p = () => state().points[props.idx];
    const isDest = () => {
      const sel = selFrom();
      return sel !== null && destsFor(sel).some((m) => m.to === props.idx);
    };
    const isSel = () => selFrom() === props.idx;
    const canPick = () => phase() === "moving" && destsFor(props.idx).length > 0;
    const shown = () => Math.min(p().count, 5);
    return (
      <button
        type="button"
        class={[
          "bg-point",
          {
            alt: props.idx % 2 === 1,
            bottom: props.bottom,
            dest: isDest(),
            sel: isSel(),
            pickable: canPick(),
          },
        ]}
        aria-label={
          `ポイント ${props.idx + 1}` +
          (p().owner ? ` ${p().owner === "player" ? "あなた" : "CPU"} ${p().count}枚` : "")
        }
        onClick={() => onPointClick(props.idx)}
      >
        <span class="bg-tris" />
        <span class={"bg-stack" + (props.bottom ? " rev" : "")}>
          <For each={Array.from({ length: shown() }, (_, i) => i)}>
            {() => <span class={"bg-checker " + (p().owner === "player" ? "mine" : "cpu")} />}
          </For>
          <Show when={p().count > 5}>
            <span class="bg-count">{p().count}</span>
          </Show>
        </span>
        <span class="bg-pnum">{props.idx + 1}</span>
      </button>
    );
  }

  const topRow = Array.from({ length: 12 }, (_, i) => i + 12); // 12..23
  const bottomRow = Array.from({ length: 12 }, (_, i) => 11 - i); // 11..0

  return (
    <main class="page">
      <header class="game-head">
        <h1>バックギャモン</h1>
        <p>サイコロの目で駒を進め、15枚すべてを先に上げた方の勝ち。相手の単独の駒は叩いてバーへ送れる</p>
      </header>

      <nav class="toolbar" aria-label="画面移動">
        <a class="btn btn--ghost" href={url("/")}>← ハブ</a>
      </nav>

      <div class="toolbar">
        <div class="seg" role="group" aria-label="難易度">
          <For each={BG_DIFFICULTIES}>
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
        <div class="stat"><div class="label">あなたの残り</div><div class="value">{pipCount(state(), "player")}</div></div>
        <div class="stat"><div class="label">CPUの残り</div><div class="value">{pipCount(state(), "cpu")}</div></div>
        <div class="stat"><div class="label">勝ち</div><div class="value">{myStats()?.wins ?? 0}</div></div>
        <div class="stat"><div class="label">負け</div><div class="value">{myStats()?.losses ?? 0}</div></div>
      </section>

      <Show when={message()}>
        <p class="rv-message" role="status">{message()}</p>
      </Show>

      <Show when={phase() === "over"}>
        <div class="game-banner">
          <div>
            <div class="msg">{isWon(state(), "player") ? "勝利！" : "敗北…"}</div>
            <div class="sub">記録はこのブラウザに保存されます。</div>
          </div>
          <div class="spacer" />
          <button class="btn btn--primary" type="button" onClick={() => newGame(diffIdx())}>
            もう一度
          </button>
        </div>
      </Show>

      <div class="board-frame bg-frame">
        <div class="bg-board">
          <div class="bg-row">
            <For each={topRow}>
              {(idx) => <PointCell idx={idx} bottom={false} />}
            </For>
          </div>
          <div class="bg-mid">
            <button
              type="button"
              class={"bg-bar" + (selFrom() === "bar" ? " sel" : "")}
              aria-label="あなたのバー"
              onClick={onBarClick}
            >
              <span class="bg-barlabel">バー あなた</span>
              <span class="bg-barstack">
                <For each={Array.from({ length: state().bar.player }, (_, i) => i)}>
                  {() => <span class="bg-checker mine" />}
                </For>
              </span>
              <span class="bg-off">上がり {state().off.player}</span>
            </button>
            <div class="bg-dicezone">
              <Show when={dice()} fallback={<span class="bg-turn">{phase() === "cpu" ? "CPUの番" : "あなたの番"}</span>}>
                <span class="bg-die">{dice()![0]}</span>
                <span class="bg-die">{dice()![1]}</span>
                <Show when={dice()![0] === dice()![1]}>
                  <span class="bg-double">ゾロ目（4回分）</span>
                </Show>
              </Show>
              <Show when={phase() === "moving" && selFrom() !== null && destsFor(selFrom()!).some((m) => m.to === "off")}>
                <button type="button" class="btn btn--primary" onClick={onOffClick}>
                  上がる
                </button>
              </Show>
            </div>
            <div class="bg-bar cpu">
              <span class="bg-barlabel">バー CPU</span>
              <span class="bg-barstack">
                <For each={Array.from({ length: state().bar.cpu }, (_, i) => i)}>
                  {() => <span class="bg-checker cpu" />}
                </For>
              </span>
              <span class="bg-off">上がり {state().off.cpu}</span>
            </div>
          </div>
          <div class="bg-row">
            <For each={bottomRow}>
              {(idx) => <PointCell idx={idx} bottom={true} />}
            </For>
          </div>
        </div>
      </div>

      <div class="toolbar">
        <Show when={phase() === "roll"}>
          <button class="btn btn--primary" type="button" onClick={onRoll}>
            サイコロを振る
          </button>
        </Show>
        <Show when={phase() === "moving"}>
          <span class="bg-hint">駒をタップ → 移動先（光っているポイント）をタップ</span>
        </Show>
      </div>

      <details class="panel">
        <summary>遊び方 <span class="chev">▼</span></summary>
        <div class="body">
          <p>あなたは下段右側（6〜1番）がホームで、駒を番号の小さい方へ進めます。サイコロを振り、出目の数だけ駒を進めます。ゾロ目は4回分使えます。両方の目を使える場合は両方使うのがルールで、片方しか使えない場合は大きい目が優先されます（選べる手はその範囲で示されます）。</p>
          <p>相手の駒が2枚以上あるポイントには入れません。1枚だけの場所に入るとヒットになり、その駒はバーへ送られます。バーに駒があるときは、まず相手陣地（24〜19番）へ侵入しなければなりません。</p>
          <p>自分の駒が全部ホーム（6〜1番）に入ったら、ゴールへ上げる（ベアリングオフ）ことができます。ちょうどの目で上げられ、大きい目では一番奥の駒だけ上げられます。15枚先に上げ切った方の勝ちです。</p>
          <p>難易度は CPU の強さです。かんたんはランダム寄り、ふつうは貪欲、むずかしいはブロットの危険まで読んで選びます。</p>
        </div>
      </details>
    </main>
  );
}
