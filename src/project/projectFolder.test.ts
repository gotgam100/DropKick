import { describe, expect, it } from "vitest";
import { joinFolder } from "./projectFolder";

describe("기본 저장 위치", () => {
  it("폴더와 파일 이름을 잇는다", () => {
    expect(joinFolder("/Users/작가/Documents", "제목.dropkick")).toBe("/Users/작가/Documents/제목.dropkick");
    expect(joinFolder("/Users/작가/Documents/", "제목.dropkick")).toBe("/Users/작가/Documents/제목.dropkick");
    expect(joinFolder("", "제목.dropkick")).toBe("제목.dropkick");
  });
});
