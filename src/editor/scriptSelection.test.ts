import { describe, expect, it } from "vitest";
import { mergeBoxes, toLineBox } from "./scriptSelection";

const box = (left: number, right: number, top = 0, bottom = 20) => ({ left, right, top, bottom });

describe("원고 선택 칠하기", () => {
  it("같은 화면 줄에 붙은 글자 조각은 한 칸으로 합친다 (겹쳐 칠해 진해지지 않게)", () => {
    expect(mergeBoxes([box(0, 50), box(50, 80), box(81, 120)])).toEqual([box(0, 120)]);
  });

  it("다른 화면 줄은 따로 둔다", () => {
    expect(mergeBoxes([box(0, 100, 0, 20), box(0, 60, 21, 41)])).toEqual([box(0, 100, 0, 20), box(0, 60, 21, 41)]);
  });

  it("같은 줄이라도 떨어져 있으면 따로 둔다 (인물 이름 뒤 줄바꿈 표시 등)", () => {
    expect(mergeBoxes([box(200, 240), box(0, 40)])).toEqual([box(0, 40), box(200, 240)]);
  });

  it("폭이 없는 네모는 버린다", () => {
    expect(mergeBoxes([box(10, 10), box(0, 5)])).toEqual([box(0, 5)]);
  });

  it("글자 네모를 줄 높이만큼 위아래로 늘린다 (가운데 기준)", () => {
    expect(toLineBox({ left: 3, right: 9, top: 12, bottom: 28 }, 20.8)).toEqual({ left: 3, right: 9, top: 9.6, bottom: 30.4 });
  });

  it("줄 끝 칸이 글자 칸보다 조금 위에 있어도 왼쪽 끝은 글자 시작에서 잡는다 (맥 웹뷰)", () => {
    const text = { left: 0, right: 100, top: 10, bottom: 30 };
    const newline = { left: 100, right: 106, top: 9, bottom: 29 };
    expect(mergeBoxes([text, newline])).toEqual([{ left: 0, right: 106, top: 10, bottom: 30 }]);
  });
});
