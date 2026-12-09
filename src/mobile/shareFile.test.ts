import { describe, expect, it } from "vitest";
import { exportFolderLabel } from "./shareFile";

describe("exportFolderLabel (아이패드·아이폰 내보내기 위치)", () => {
  it("아이패드는 나의 iPad, 아이폰은 나의 iPhone", () => {
    expect(exportFolderLabel(false)).toBe("파일 앱 › 나의 iPad › DropKick");
    expect(exportFolderLabel(true)).toBe("파일 앱 › 나의 iPhone › DropKick");
  });
});
