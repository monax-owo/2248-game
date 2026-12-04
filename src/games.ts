// ゲームレジストリ
// ハブの一覧カードとルート定義はここから生成される。
// ゲーム追加 = この配列に1件追加（コンポーネントを指定）するだけで、
// ルートは router.ts 側が path / settingsPath から自動で張る。
import type { Component } from "solid-js";
import Game2248 from "./pages/Game2248.js";
import Settings2248 from "./pages/Settings2248.js";
import Circuit from "./pages/Circuit.js";
import Tetris from "./pages/Tetris.js";
import Minesweeper from "./pages/Minesweeper.js";
import LightsOut from "./pages/LightsOut.js";
import Sudoku from "./pages/Sudoku.js";
import Nonogram from "./pages/Nonogram.js";
import Fifteen from "./pages/Fifteen.js";
import Game2048 from "./pages/Game2048.js";
import Sokoban from "./pages/Sokoban.js";
import Reversi from "./pages/Reversi.js";
import Connect4 from "./pages/Connect4.js";
import OneTouch from "./pages/OneTouch.js";
import Snake from "./pages/Snake.js";
import Breakout from "./pages/Breakout.js";
import Memory from "./pages/Memory.js";
import Hanoi from "./pages/Hanoi.js";
import FloodIt from "./pages/FloodIt.js";
import SameGame from "./pages/SameGame.js";
import PegSolitaire from "./pages/PegSolitaire.js";
import IceSlide from "./pages/IceSlide.js";
import WhackAMole from "./pages/WhackAMole.js";
import Typing from "./pages/Typing.js";
import Mahjong from "./pages/Mahjong.js";
import Wordle from "./pages/Wordle.js";
import Pong from "./pages/Pong.js";
import DotMaze from "./pages/DotMaze.js";
import Asteroids from "./pages/Asteroids.js";
import Invaders from "./pages/Invaders.js";
import Klondike from "./pages/Klondike.js";
import Spider from "./pages/Spider.js";
import FreeCell from "./pages/FreeCell.js";
import RushHour from "./pages/RushHour.js";
import Tangram from "./pages/Tangram.js";
import Blackjack from "./pages/Blackjack.js";
import Pyramid from "./pages/Pyramid.js";
import Golf from "./pages/Golf.js";
import Kakuro from "./pages/Kakuro.js";
import Backgammon from "./pages/Backgammon.js";

export interface GameEntry {
  id: string;
  title: string;
  description: string;
  /** ゲーム画面のパス */
  path: string;
  /** 設定画面のパス（設定画面を持つゲームのみ） */
  settingsPath?: string;
  component: Component;
  settingsComponent?: Component;
}

export const GAMES: GameEntry[] = [
  {
    id: "2248",
    title: "2248",
    description: "同じ数字をつないで、大きな数字を作るパズル",
    path: "/2248",
    settingsPath: "/2248/settings",
    component: Game2248,
    settingsComponent: Settings2248,
  },
  {
    id: "circuit",
    title: "Circuit",
    description: "タイルを回して、電源からすべての配線に電気を通すパズル",
    path: "/circuit",
    component: Circuit,
  },
  {
    id: "tetris",
    title: "テトリス",
    description: "落ちてくるブロックを並べて、横一列をそろえて消す",
    path: "/tetris",
    component: Tetris,
  },
  {
    id: "minesweeper",
    title: "マインスイーパ",
    description: "数字を手がかりに、地雷を踏まずにすべてのマスを開く",
    path: "/minesweeper",
    component: Minesweeper,
  },
  {
    id: "lightsout",
    title: "ライツアウト",
    description: "押すと周囲も反転するライトを、すべて消す",
    path: "/lightsout",
    component: LightsOut,
  },
  {
    id: "sudoku",
    title: "数独",
    description: "行・列・ブロックに1〜9を重複なく入れる（一意解保証）",
    path: "/sudoku",
    component: Sudoku,
  },
  {
    id: "nonogram",
    title: "ノノグラム",
    description: "数字をヒントにマスを塗って、模様を完成させる",
    path: "/nonogram",
    component: Nonogram,
  },
  {
    id: "fifteen",
    title: "15パズル",
    description: "タイルをスライドさせて、数字を順番に並べる",
    path: "/fifteen",
    component: Fifteen,
  },
  {
    id: "g2048",
    title: "2048",
    description: "タイルを滑らせて同じ数字を重ね、2048を目指す",
    path: "/2048",
    component: Game2048,
  },
  {
    id: "sokoban",
    title: "倉庫番",
    description: "箱を押して、全部のゴールへ運ぶ",
    path: "/sokoban",
    component: Sokoban,
  },
  {
    id: "reversi",
    title: "リバーシ",
    description: "石を挟んでひっくり返す、CPU対戦ボードゲーム",
    path: "/reversi",
    component: Reversi,
  },
  {
    id: "connect4",
    title: "四目並べ",
    description: "列に石を落として4つ並べる、CPU対戦パズル",
    path: "/connect4",
    component: Connect4,
  },
  {
    id: "onetouch",
    title: "一筆書き",
    description: "すべての線を一度ずつ辿るパズル（解ける形だけ生成）",
    path: "/onetouch",
    component: OneTouch,
  },
  {
    id: "snake",
    title: "スネーク",
    description: "餌を食べて伸びる、クラシックなヘビゲーム",
    path: "/snake",
    component: Snake,
  },
  {
    id: "breakout",
    title: "ブロック崩し",
    description: "パドルでボールを跳ね返してブロックを全部消す",
    path: "/breakout",
    component: Breakout,
  },
  {
    id: "memory",
    title: "神経衰弱",
    description: "カードをめくって同じ絵柄のペアをそろえる",
    path: "/memory",
    component: Memory,
  },
  {
    id: "hanoi",
    title: "ハノイの塔",
    description: "円盤を全部別の棒へ移す、古典パズル",
    path: "/hanoi",
    component: Hanoi,
  },
  {
    id: "floodit",
    title: "フラッドイット",
    description: "左上の領域を1色ずつ広げて、制限手数内に全面をそろえる",
    path: "/floodit",
    component: FloodIt,
  },
  {
    id: "samegame",
    title: "セイムゲーム",
    description: "同色の塊を消して落下させ、できるだけ全部消す",
    path: "/samegame",
    component: SameGame,
  },
  {
    id: "pegsolitaire",
    title: "ペグソリティア",
    description: "ペグを跳び越えて取り除き、最後の1個を目指す",
    path: "/pegsolitaire",
    component: PegSolitaire,
  },
  {
    id: "iceslide",
    title: "氷のスライドパズル",
    description: "壁まで滑るコマを、ゴールのマスにぴたり止める",
    path: "/iceslide",
    component: IceSlide,
  },
  {
    id: "whackamole",
    title: "モグラたたき",
    description: "顔を出したモグラを引っ込む前に叩く反射ゲーム",
    path: "/whackamole",
    component: WhackAMole,
  },
  {
    id: "typing",
    title: "ローマ字タイピング",
    description: "表示された単語をローマ字で打つ、速さと正確さの勝負",
    path: "/typing",
    component: Typing,
  },
  {
    id: "mahjong",
    title: "麻雀ソリティア",
    description: "フリーな同種の牌ペアを消していく、上海風パズル",
    path: "/mahjong",
    component: Mahjong,
  },
  {
    id: "wordle",
    title: "ワードル",
    description: "隠れた英単語を6回までの推測で当てる、文字のヒントが頼りのゲーム",
    path: "/wordle",
    component: Wordle,
  },
  {
    id: "pong",
    title: "ポン",
    description: "左パドルで打ち返す、CPU対戦の元祖ボールゲーム",
    path: "/pong",
    component: Pong,
  },
  {
    id: "dotmaze",
    title: "ドットイート",
    description: "迷路のドットを全部食べる、ゴースト回避アクションパズル",
    path: "/dotmaze",
    component: DotMaze,
  },
  {
    id: "asteroids",
    title: "アステロイド",
    description: "弾で岩を割る、ベクタースキャン風シューティング",
    path: "/asteroids",
    component: Asteroids,
  },
  {
    id: "invaders",
    title: "インベーダー",
    description: "迫る敵編隊を撃ち落とす、固定画面シューティング",
    path: "/invaders",
    component: Invaders,
  },
  {
    id: "klondike",
    title: "クロンダイク",
    description: "場札を赤黒交互に並べ、組札に A から K を集める定番ソリティア",
    path: "/klondike",
    component: Klondike,
  },
  {
    id: "spider",
    title: "スパイダー",
    description: "同じ絵柄で K から A をそろえて回収する、104枚のソリティア",
    path: "/spider",
    component: Spider,
  },
  {
    id: "freecell",
    title: "フリーセル",
    description: "フリーセルを作業場に、全部のカードをホームセルへ集めるソリティア",
    path: "/freecell",
    component: FreeCell,
  },
  {
    id: "rushhour",
    title: "ラッシュアワー",
    description: "車をスライドさせて、赤い車を出口から出す渋滞パズル",
    path: "/rushhour",
    component: RushHour,
  },
  {
    id: "tangram",
    title: "タングラム",
    description: "7つのピースをシルエットに合わせる、古典的な図形パズル",
    path: "/tangram",
    component: Tangram,
  },
  {
    id: "blackjack",
    title: "ブラックジャック",
    description: "21に近づけてディーラーに勝つ、チップを賭けるカードゲーム",
    path: "/blackjack",
    component: Blackjack,
  },
  {
    id: "pyramid",
    title: "ピラミッド",
    description: "合計13のペアを取り除いて、ピラミッドを全部崩すソリティア",
    path: "/pyramid",
    component: Pyramid,
  },
  {
    id: "golf",
    title: "ゴルフ",
    description: "場札を ±1 のランクで捨て札に重ねていくソリティア",
    path: "/golf",
    component: Golf,
  },
  {
    id: "kakuro",
    title: "カックロ",
    description: "ヒントの合計に合わせて、重複なく数字を入れるパズル（一意解保証）",
    path: "/kakuro",
    component: Kakuro,
  },
  {
    id: "backgammon",
    title: "バックギャモン",
    description: "サイコロで駒を進め、15枚先に上げ切る CPU対戦ボードゲーム",
    path: "/backgammon",
    component: Backgammon,
  },
];
