// ローマ字タイピング ロジック（UI 非依存の純粋モジュール）
// 単語リストはコード内に持ち、外部通信はしない。
// 難易度は単語の長さと制限時間で変える。時間内に何単語打てるかを競う。
export interface TpWord {
  ja: string;
  romaji: string;
}

export const TP_WORDS: TpWord[] = [
  // 短い単語（3〜5文字）
  { ja: "ねこ", romaji: "neko" }, { ja: "いぬ", romaji: "inu" },
  { ja: "そら", romaji: "sora" }, { ja: "うみ", romaji: "umi" },
  { ja: "はな", romaji: "hana" }, { ja: "あめ", romaji: "ame" },
  { ja: "ゆき", romaji: "yuki" }, { ja: "もり", romaji: "mori" },
  { ja: "かわ", romaji: "kawa" }, { ja: "やま", romaji: "yama" },
  { ja: "みず", romaji: "mizu" }, { ja: "ほん", romaji: "hon" },
  { ja: "ペン", romaji: "pen" }, { ja: "いす", romaji: "isu" },
  { ja: "えいが", romaji: "eiga" }, { ja: "げんき", romaji: "genki" },
  { ja: "りんご", romaji: "ringo" }, { ja: "みかん", romaji: "mikan" },
  { ja: "やさい", romaji: "yasai" }, { ja: "ラジオ", romaji: "rajio" },
  { ja: "かばん", romaji: "kaban" }, { ja: "とけい", romaji: "tokei" },
  // 中くらいの単語（5〜7文字）
  { ja: "さくら", romaji: "sakura" }, { ja: "ひかり", romaji: "hikari" },
  { ja: "がっこう", romaji: "gakkou" }, { ja: "でんしゃ", romaji: "densha" },
  { ja: "おはよう", romaji: "ohayou" }, { ja: "せんせい", romaji: "sensei" },
  { ja: "スマホ", romaji: "sumaho" }, { ja: "テレビ", romaji: "terebi" },
  { ja: "バナナ", romaji: "banana" }, { ja: "いちご", romaji: "ichigo" },
  { ja: "つくえ", romaji: "tsukue" }, { ja: "めがね", romaji: "megane" },
  { ja: "ざっし", romaji: "zasshi" }, { ja: "りょうり", romaji: "ryouri" },
  { ja: "おんがく", romaji: "ongaku" }, { ja: "しんぶん", romaji: "shinbun" },
  { ja: "りょこう", romaji: "ryokou" }, { ja: "かいもの", romaji: "kaimono" },
  { ja: "せんたく", romaji: "sentaku" }, { ja: "コンビニ", romaji: "konbini" },
  { ja: "ひこうき", romaji: "hikouki" }, { ja: "だいがく", romaji: "daigaku" },
  { ja: "しょうぼう", romaji: "shoubou" }, { ja: "デパート", romaji: "depaato" },
  { ja: "くうこう", romaji: "kuukou" },
  // 長い単語（7文字以上）
  { ja: "ともだち", romaji: "tomodachi" }, { ja: "じてんしゃ", romaji: "jitensha" },
  { ja: "さようなら", romaji: "sayounara" }, { ja: "こんにちは", romaji: "konnichiwa" },
  { ja: "としょかん", romaji: "toshokan" }, { ja: "しんかんせん", romaji: "shinkansen" },
  { ja: "ゆうびんきょく", romaji: "yuubinkyoku" }, { ja: "けいさつ", romaji: "keisatsu" },
  { ja: "ゆうえんち", romaji: "yuuenchi" }, { ja: "どうぶつえん", romaji: "doubutsuen" },
  { ja: "すいぞくかん", romaji: "suizokukan" }, { ja: "びじゅつかん", romaji: "bijutsukan" },
  { ja: "はくぶつかん", romaji: "hakubutsukan" }, { ja: "ちかてつ", romaji: "chikatetsu" },
  { ja: "レストラン", romaji: "resutoran" }, { ja: "たべもの", romaji: "tabemono" },
  { ja: "のみもの", romaji: "nomimono" }, { ja: "ありがとう", romaji: "arigatou" },
];

export interface TpDifficulty {
  id: string;
  label: string;
  minLen: number;
  maxLen: number;
  durationSec: number;
}

export const TP_DIFFICULTIES: TpDifficulty[] = [
  { id: "easy", label: "かんたん 短い単語・60秒", minLen: 3, maxLen: 5, durationSec: 60 },
  { id: "normal", label: "ふつう 中くらいの単語・60秒", minLen: 5, maxLen: 7, durationSec: 60 },
  { id: "hard", label: "むずかしい 長い単語・45秒", minLen: 7, maxLen: 12, durationSec: 45 },
];

/* 難易度に合う単語リスト */
export function wordsFor(d: TpDifficulty): TpWord[] {
  return TP_WORDS.filter((w) => w.romaji.length >= d.minLen && w.romaji.length <= d.maxLen);
}

/* リストからランダムに1語選ぶ。exclude と同じ単語は（候補が複数あれば）避ける。 */
export function pickWord(list: TpWord[], exclude?: TpWord, rng: () => number = Math.random): TpWord {
  const pool = list.length > 1 && exclude ? list.filter((w) => w !== exclude) : list;
  return pool[Math.floor(rng() * pool.length)];
}

/* WPM（1分あたりの単語数換算）: 正打キー数 / 5 / 経過分 */
export function calcWpm(correctKeys: number, elapsedSec: number): number {
  if (elapsedSec <= 0) return 0;
  return Math.round((correctKeys / 5) / (elapsedSec / 60));
}

/* 正確率（%）。総打鍵0なら100。 */
export function calcAccuracy(correctKeys: number, totalKeys: number): number {
  if (totalKeys <= 0) return 100;
  return Math.round((correctKeys / totalKeys) * 1000) / 10;
}
