import { describe, expect, it } from "vitest";
import { comparableDocText, structureText } from "./docText";
import { createDefaultStructureBoard, serializeStructureBoard } from "../structure/structureModel";

describe("수정고 비교용 문서 글", () => {
  it("일반 문서는 그대로", () => {
    expect(comparableDocText("memo", "# 메모\n- 하나")).toBe("# 메모\n- 하나");
  });

  it("3막 구조는 막·비트마다 한 줄로 풀어 쓴다", () => {
    const board = createDefaultStructureBoard();
    const first = board.beats[0];
    first.synopsis = "반지하 집의 아침";
    first.range = {
      start: { key: "a", sceneNumber: 1, heading: "실내. 집 - 낮", snippet: "" },
      end: { key: "b", sceneNumber: 3, heading: "실외. 거리 - 낮", snippet: "" },
    };
    const text = structureText(serializeStructureBoard(board));
    const lines = text.split("\n");
    expect(lines[0]).toBe("1막 · 설정");
    expect(lines[1]).toBe(`· ${first.title} — 씬 1. ~ 3.`);
    expect(lines[2]).toBe("    반지하 집의 아침");
    // 아무것도 놓지 않은 비트는 제목만
    expect(lines[3]).toBe(`· ${board.beats[1].title}`);
    expect(text).toContain("3막 · 해결");
  });

  it("비트를 옮기면 그 비트 줄만 달라진다", () => {
    const board = createDefaultStructureBoard();
    const before = structureText(serializeStructureBoard(board));
    board.beats[1].range = {
      start: { key: "c", sceneNumber: 2, heading: "", snippet: "" },
      end: { key: "c", sceneNumber: 2, heading: "", snippet: "" },
    };
    const after = structureText(serializeStructureBoard(board));
    const changed = after.split("\n").filter((l, i) => l !== before.split("\n")[i]);
    expect(changed).toEqual([`· ${board.beats[1].title} — 씬 2.`]);
  });
});
