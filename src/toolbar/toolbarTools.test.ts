import { describe, expect, it } from "vitest";
import { ALL_TOOLS, MAX_TOOLS, hiddenToolsOf, moveTool, normalizeToolbar, toggleTool, visibleTools } from "./toolbarTools";

describe("도구 막대 편집", () => {
  it("저장된 값이 없으면 화면 나누기·3막 구조·통계만 이 순서로 켠다 (스크립트 설정은 기본 도구가 아님)", () => {
    const entries = normalizeToolbar(null);
    expect(entries.map((t) => t.id)).toEqual([...ALL_TOOLS]);
    expect(visibleTools(entries)).toEqual(["split", "structure", "stats"]);
  });

  it("저장된 순서를 지키고, 모르는 도구·겹친 도구는 버리고 빠진 도구는 꺼진 채 끝에 붙인다", () => {
    const entries = normalizeToolbar([
      { id: "stats", on: true },
      { id: "nope", on: true },
      { id: "guide", on: true },
      { id: "pdf", on: true },
      { id: "stats", on: false },
    ]);
    expect(entries.slice(0, 2)).toEqual([
      { id: "stats", on: true },
      { id: "pdf", on: true },
    ]);
    expect(entries).toHaveLength(ALL_TOOLS.length);
    expect(visibleTools(entries)).toEqual(["stats", "pdf"]);
  });

  it("켜고 끈다", () => {
    const entries = normalizeToolbar(null);
    expect(visibleTools(toggleTool(entries, "pdf"))).toEqual(["split", "structure", "stats", "pdf"]);
    expect(visibleTools(toggleTool(entries, "split"))).toEqual(["structure", "stats"]);
  });

  it(`켜진 도구는 최대 ${MAX_TOOLS}개 (지금 도구는 모두 ${ALL_TOOLS.length}개)`, () => {
    expect(ALL_TOOLS.length).toBeLessThanOrEqual(MAX_TOOLS);
    const all = normalizeToolbar(ALL_TOOLS.map((id) => ({ id, on: true })));
    expect(visibleTools(all)).toHaveLength(ALL_TOOLS.length);
    // 다 켜진 상태에서 하나를 끄고 다시 켤 수 있다
    expect(visibleTools(toggleTool(toggleTool(all, "pdf"), "pdf"))).toHaveLength(ALL_TOOLS.length);
  });

  it("끌어서 순서를 바꾼다", () => {
    const entries = normalizeToolbar(null);
    const moved = moveTool(entries, 0, 2);
    expect(moved.slice(0, 3).map((t) => t.id)).toEqual(["structure", "stats", "split"]);
    expect(moveTool(entries, 9, 0)).toEqual(entries);
  });
});

describe("가려진 도구 (⋯ 메뉴)", () => {
  it("첫 줄 아래로 밀려난 도구만, 도구 막대 순서대로", () => {
    const tops = new Map([
      ["split", 40],
      ["structure", 6],
      ["stats", 40],
    ] as const);
    expect(hiddenToolsOf(["split", "structure", "stats"], tops, 6)).toEqual(["split", "stats"]);
  });
  it("모두 첫 줄이면 없음, 재지 못한 도구는 빼지 않음", () => {
    expect(hiddenToolsOf(["split", "stats"], new Map([["split", 6]]), 6)).toEqual([]);
  });
});
