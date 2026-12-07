import { describe, expect, it } from "vitest";
import { parseReleaseNotes } from "./releaseNotes";

describe("업데이트 창의 달라진 점", () => {
  it("첫 줄은 제목(앞의 'DropKick 버전 —'는 뗀다), - 줄은 항목", () => {
    const notes = parseReleaseNotes(
      "DropKick 0.8.1 — 경계선 끌기 고침\n\n- 사이드바나 화면 나누기의 가운데 경계선을 끌 때 원고 글이 선택되던 문제를 고쳤습니다\n- 둘째 항목",
    );
    expect(notes.title).toBe("경계선 끌기 고침");
    expect(notes.items).toEqual(["사이드바나 화면 나누기의 가운데 경계선을 끌 때 원고 글이 선택되던 문제를 고쳤습니다", "둘째 항목"]);
  });

  it("들여 쓴 이어지는 줄은 앞 항목에 붙이고, 제목이 없으면 빈 제목", () => {
    const notes = parseReleaseNotes("- 첫 항목\n  이어지는 글\n- 둘째");
    expect(notes.title).toBe("");
    expect(notes.items).toEqual(["첫 항목 이어지는 글", "둘째"]);
  });

  it("마크다운 제목 기호와 다른 구분 기호도 뗀다", () => {
    expect(parseReleaseNotes("## DropKick v0.9.0: 새 기능\n* 하나").title).toBe("새 기능");
    expect(parseReleaseNotes("작은 고침").title).toBe("작은 고침");
  });

  it("글이 없으면 비어 있다", () => {
    expect(parseReleaseNotes(undefined)).toEqual({ title: "", items: [] });
    expect(parseReleaseNotes("\n\n")).toEqual({ title: "", items: [] });
  });
});
