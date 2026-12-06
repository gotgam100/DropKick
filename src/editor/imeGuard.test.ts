import { describe, expect, it } from "vitest";
import { isImeHandledBackspace } from "./imeGuard";

describe("한글 입력기 백스페이스", () => {
  it("입력기가 이미 처리한 백스페이스(keyCode 229)는 편집기가 다시 지우지 않는다", () => {
    expect(isImeHandledBackspace({ key: "Backspace", keyCode: 229 })).toBe(true);
  });

  it("보통 백스페이스(keyCode 8)와 다른 키는 그대로 처리한다", () => {
    expect(isImeHandledBackspace({ key: "Backspace", keyCode: 8 })).toBe(false);
    expect(isImeHandledBackspace({ key: "ㅁ", keyCode: 229 })).toBe(false);
    expect(isImeHandledBackspace({ key: "Enter", keyCode: 229 })).toBe(false);
  });
});
