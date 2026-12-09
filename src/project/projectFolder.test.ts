import { describe, expect, it } from "vitest";
import { isInFolder, joinFolder, projectPathLabel } from "./projectFolder";

describe("기본 저장 위치", () => {
  it("폴더와 파일 이름을 잇는다", () => {
    expect(joinFolder("/Users/작가/Documents", "제목.dropkick")).toBe("/Users/작가/Documents/제목.dropkick");
    expect(joinFolder("/Users/작가/Documents/", "제목.dropkick")).toBe("/Users/작가/Documents/제목.dropkick");
    expect(joinFolder("", "제목.dropkick")).toBe("제목.dropkick");
  });
});

describe("isInFolder", () => {
  it("폴더 안의 프로젝트만 참", () => {
    const cloud = "/Users/a/Library/Mobile Documents/iCloud~com~baekmac~dropkick/Documents";
    expect(isInFolder(`${cloud}/제목.dropkick`, cloud)).toBe(true);
    expect(isInFolder(`${cloud}/`.replace(/\/$/, "") + "/폴더/제목.dropkick", `${cloud}/`)).toBe(true);
    expect(isInFolder("/Users/a/Documents/제목.dropkick", cloud)).toBe(false);
    expect(isInFolder(`${cloud}2/제목.dropkick`, cloud)).toBe(false);
    expect(isInFolder(null, cloud)).toBe(false);
    expect(isInFolder("/x/제목.dropkick", "")).toBe(false);
  });
});

describe("안내 창의 프로젝트 위치", () => {
  const cloud = "/Users/me/Library/Mobile Documents/iCloud~com~baekmac~dropkick/Documents";
  it("iCloud 안이면 iCloud Drive › DropKick으로", () => {
    expect(projectPathLabel(`${cloud}/작품/제목.dropkick`, cloud)).toBe("iCloud Drive › DropKick › 작품 › 제목.dropkick");
  });
  it("이 기기 폴더 안이면 기기 이름으로", () => {
    expect(projectPathLabel("/var/app/Documents/제목.dropkick", cloud, "/var/app/Documents", "나의 iPad")).toBe(
      "나의 iPad › DropKick › 제목.dropkick",
    );
  });
  it("맥 홈 폴더는 ~로 줄인다", () => {
    expect(projectPathLabel("/Users/me/Desktop/제목.dropkick", cloud)).toBe("~/Desktop/제목.dropkick");
  });
});
