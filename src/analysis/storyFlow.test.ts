import { describe, expect, it } from "vitest";
import type { SceneSummary, SectionSummary } from "./analyze";
import { phaseOfActTitle, storyFlow } from "./storyFlow";

const scene = (line: number, eighths: number): SceneSummary => ({
  line,
  number: line,
  heading: "실내. 거실 - 낮",
  page: 1,
  eighths,
  characters: [],
  speeches: 0,
  synopsis: [],
  text: "",
});
const act = (line: number): SectionSummary => ({ kind: "act", line, title: "막" });

describe("이야기 흐름", () => {
  it("막이 없으면 한 가지 색, 25%·중간·75% 자리는 길이로 계산한다", () => {
    const flow = storyFlow({ scenes: [scene(1, 8), scene(2, 8), scene(3, 8), scene(4, 8)], sections: [] });
    expect(flow.phases).toBeNull();
    expect(flow.marks.map((m) => m.at)).toEqual([0.25, 0.5, 0.75]);
  });

  it("긴 씬이 있으면 그 씬 안쪽에 눈금이 온다", () => {
    const flow = storyFlow({ scenes: [scene(1, 24), scene(2, 8)], sections: [] });
    // 25% 지점 = 8/32 → 첫 씬(24)의 1/3 → 씬 두 개 중 0 + 1/3 → 1/6
    expect(flow.marks[0].at).toBeCloseTo(1 / 6);
  });

  it("막이 셋이면 2막을 길이 절반에서 전반·후반으로 나눈다", () => {
    const flow = storyFlow({
      scenes: [scene(2, 8), scene(4, 8), scene(5, 8), scene(6, 8), scene(7, 8), scene(9, 8)],
      sections: [act(1), act(3), act(8)],
    });
    expect(flow.phases).toEqual(["act-1", "act-2a", "act-2a", "act-2b", "act-2b", "act-3"]);
    expect(flow.segments.map((s) => [s.phase, s.scenes])).toEqual([
      ["act-1", 1],
      ["act-2a", 2],
      ["act-2b", 2],
      ["act-3", 1],
    ]);
  });

  it("막이 넷이면 차례대로 1막·2막 전반·2막 후반·3막", () => {
    const flow = storyFlow({
      scenes: [scene(2, 8), scene(4, 8), scene(6, 8), scene(8, 8)],
      sections: [act(1), act(3), act(5), act(7)],
    });
    expect(flow.phases).toEqual(["act-1", "act-2a", "act-2b", "act-3"]);
  });

  it("첫 막 앞의 씬은 1막으로 본다", () => {
    const flow = storyFlow({ scenes: [scene(1, 8), scene(3, 8), scene(5, 8)], sections: [act(2), act(4)] });
    expect(flow.phases).toEqual(["act-1", "act-1", "act-3"]);
  });

  it("막 이름(1막·2막 전반·2막 후반·3막)이 있으면 그것을 따르고, 첫 막 앞은 비워 둔다", () => {
    const named = (line: number, title: string): SectionSummary => ({ kind: "act", line, title });
    const flow = storyFlow({
      scenes: [scene(1, 8), scene(3, 8), scene(5, 8), scene(7, 8), scene(9, 8)],
      sections: [named(2, "1막 · 설정"), named(4, "프롤로그"), named(6, "2막 후반"), named(8, "3막")],
    });
    expect(flow.source).toBe("named");
    expect(flow.phases).toEqual([null, "act-1", "act-1", "act-2b", "act-3"]);
  });

  it("막 줄 제목을 구간으로 읽는다", () => {
    expect(phaseOfActTitle("1막")).toBe("act-1");
    expect(phaseOfActTitle("2막 전반 · 재미")).toBe("act-2a");
    expect(phaseOfActTitle("2막후반")).toBe("act-2b");
    expect(phaseOfActTitle("2막")).toBe("act-2a");
    expect(phaseOfActTitle("3막 · 해결")).toBe("act-3");
    expect(phaseOfActTitle("프롤로그")).toBeNull();
  });
});
