import { describe, expect, it } from "vitest";
import { changedElsewhere, cleanProjectName, syncAction, uniqueProjectName } from "./cloudSync";
import { folderLabel } from "./projectFolder";

describe("다른 기기에서 바뀌었는지", () => {
  it("적어 둔 시각과 다르면 바뀐 것", () => {
    expect(changedElsewhere(1000, 2000)).toBe(true);
    expect(changedElsewhere(1000, 1000)).toBe(false);
  });
  it("적어 둔 게 없거나 파일이 없으면 바뀐 것으로 보지 않는다", () => {
    expect(changedElsewhere(null, 2000)).toBe(false);
    expect(changedElsewhere(0, 2000)).toBe(false);
    expect(changedElsewhere(1000, 0)).toBe(false);
  });
  it("돌아왔을 때: 안 고쳤으면 다시 불러오고, 양쪽 다 고쳤으면 묻는다", () => {
    expect(syncAction(false, true)).toBe("nothing");
    expect(syncAction(true, false)).toBe("reload");
    expect(syncAction(true, true)).toBe("ask");
  });
});

describe("프로젝트 이름", () => {
  it("못 쓰는 글자를 바꾸고 빈 이름은 제목 없음", () => {
    expect(cleanProjectName("  1막/2막: 초고 ")).toBe("1막-2막- 초고");
    expect(cleanProjectName("  ")).toBe("제목 없음");
    expect(cleanProjectName(".숨김")).toBe("숨김");
  });
  it("같은 이름이 있으면 뒤에 숫자", () => {
    expect(uniqueProjectName(["새 영화"], "다른 영화")).toBe("다른 영화");
    expect(uniqueProjectName(["새 영화", "새 영화 2"], "새 영화")).toBe("새 영화 3");
  });
  it("iCloud 폴더는 쉬운 이름으로 보인다", () => {
    expect(folderLabel("/c/Documents/", "/c/Documents")).toBe("iCloud Drive › DropKick");
    expect(folderLabel("/Users/작가/Documents", "/c/Documents")).toBe("/Users/작가/Documents");
    expect(folderLabel("/Users/작가/Documents", "")).toBe("/Users/작가/Documents");
  });
});
