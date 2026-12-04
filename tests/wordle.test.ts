import { describe, it, expect } from "vitest";
import {
  WD_DIFFICULTIES, WD_ANSWERS, WD_MAX_GUESSES,
  evaluateGuess, isValidGuess, pickAnswer, mergeKeyState, isWin,
} from "../src/games/wordle.js";

describe("wordle data", () => {
  it("難易度は文字数 4/5/6 の3段階", () => {
    expect(WD_DIFFICULTIES.map((d) => d.len)).toEqual([4, 5, 6]);
    expect(WD_MAX_GUESSES).toBe(6);
  });
  it("答えリストは長さが揃い重複なし", () => {
    for (const len of [4, 5, 6]) {
      const list = WD_ANSWERS[len];
      expect(list.length).toBeGreaterThanOrEqual(30);
      expect(new Set(list).size).toBe(list.length);
      for (const w of list) {
        expect(w).toHaveLength(len);
        expect(w).toMatch(/^[a-z]+$/);
      }
    }
  });
  it("pickAnswer はリスト内の単語を返す", () => {
    for (const len of [4, 5, 6]) {
      for (let i = 0; i < 10; i++) {
        expect(WD_ANSWERS[len]).toContain(pickAnswer(len, () => i / 10));
      }
    }
  });
  it("isValidGuess はリスト内のみ true", () => {
    expect(isValidGuess("apple")).toBe(true);
    expect(isValidGuess("crane")).toBe(false); // リストに無い単語は受理しない
    expect(isValidGuess("zzzzz")).toBe(false);
    expect(isValidGuess("qqqq")).toBe(false);
  });
});

describe("wordle evaluate", () => {
  it("完全一致は全て correct で勝利", () => {
    const m = evaluateGuess("crane", "crane");
    expect(m).toEqual(["correct", "correct", "correct", "correct", "correct"]);
    expect(isWin(m)).toBe(true);
  });
  it("位置違いは present", () => {
    expect(evaluateGuess("crane", "react")).toEqual(
      ["present", "present", "correct", "present", "absent"],
    );
  });
  it("重複文字は答えの出現回数までしか present にならない", () => {
    // answer apple (p×2), guess peppa
    expect(evaluateGuess("apple", "peppa")).toEqual(
      ["present", "present", "correct", "absent", "present"],
    );
  });
  it("correct が present より先に回数を消費する", () => {
    // answer "abbot" (b×2), guess "bobby": b at idx2 is correct
    expect(evaluateGuess("abbot", "bobby")).toEqual(
      ["present", "present", "correct", "absent", "absent"],
    );
  });
});

describe("wordle key state", () => {
  it("良いステータスが悪いものに上書きされない", () => {
    let s = mergeKeyState(new Map(), "crane", evaluateGuess("crane", "crane"));
    expect(s.get("c")).toBe("correct");
    s = mergeKeyState(s, "cxxxx".slice(0, 5), ["absent", "absent", "absent", "absent", "absent"]);
    expect(s.get("c")).toBe("correct");
    expect(s.get("x")).toBe("absent");
  });
});
