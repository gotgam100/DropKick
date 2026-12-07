/**
 * 통계 "이야기 흐름" 막대: 씬마다 막 구간(1막·2막 전반·2막 후반·3막)을 정하고,
 * 25%·중간·75% 지점이 몇 번째 씬 어디쯤인지 계산한다. (순수 함수)
 * 색은 3막 구조 창과 같은 4구간을 쓴다. 원고의 막(#) 줄 제목이 1막·2막 전반·2막 후반·3막이면 그것을 따르고
 * (첫 이름 막 앞의 씬은 회색), 그런 이름이 없으면 막(#) 줄 수로 나눈다.
 */
import type { ScriptAnalysis, SceneSummary } from "./analyze";

export type StoryPhase = "act-1" | "act-2a" | "act-2b" | "act-3";

export const PHASE_LABEL: Record<StoryPhase, string> = {
  "act-1": "1막",
  "act-2a": "2막 전반",
  "act-2b": "2막 후반",
  "act-3": "3막",
};

/** 막(#) 줄에서 고르는 이름. 이 이름으로 시작하는 막 줄만 3막 구조와 이어진다 */
export const ACT_NAMES = ["1막", "2막 전반", "2막 후반", "3막"] as const;

const PHASE_OF_NAME: [string, StoryPhase][] = [
  ["2막전반", "act-2a"],
  ["2막후반", "act-2b"],
  ["1막", "act-1"],
  ["2막", "act-2a"],
  ["3막", "act-3"],
];

/** 막 줄 제목 → 구간. "1막", "1막 · 설정", "2막 후반" 등. 그 밖의 제목(프롤로그 등)은 null */
export function phaseOfActTitle(title: string): StoryPhase | null {
  const t = title.replace(/\s+/g, "");
  for (const [name, phase] of PHASE_OF_NAME) if (t.startsWith(name)) return phase;
  return null;
}

/**
 * 씬마다 구간 (원고의 이름 있는 막 줄 기준). 이름 있는 막 줄이 하나도 없으면 null.
 * 첫 이름 막 앞의 씬은 null(막 미지정). 이름 없는 막 줄(프롤로그 등)은 구간을 바꾸지 않는다.
 */
export function namedActPhases(
  analysis: Pick<ScriptAnalysis, "scenes" | "sections">,
): (StoryPhase | null)[] | null {
  const acts = analysis.sections
    .filter((s) => s.kind === "act")
    .map((s) => ({ line: s.line, phase: phaseOfActTitle(s.title) }))
    .filter((a): a is { line: number; phase: StoryPhase } => a.phase !== null);
  if (acts.length === 0) return null;
  return analysis.scenes.map((scene) => {
    let phase: StoryPhase | null = null;
    for (const a of acts) if (a.line < scene.line) phase = a.phase;
    return phase;
  });
}

export type PhaseSegment = {
  /** null: 막을 정하지 않은 씬들 */
  phase: StoryPhase | null;
  /** 이 구간의 씬 수 (막대 폭) */
  scenes: number;
  /** 이 구간의 길이 (1/8페이지) */
  eighths: number;
};

export type StoryFlow = {
  /** 씬마다 막 구간(막 미지정은 null). 나눌 기준이 없으면 전체가 null (한 가지 색) */
  phases: (StoryPhase | null)[] | null;
  /** 색을 나눈 기준: 이름 있는 막(1막·2막 전반…) / 막(#) 줄 수 */
  source: "named" | "acts" | null;
  segments: PhaseSegment[];
  /** 25%·50%·75% 지점의 가로 위치 (0~1, 씬 막대 기준) */
  marks: { at: number; label: string }[];
};

/** 씬마다 몇 번째 막(#)에 속하는지. 첫 막 앞의 씬은 첫 막으로 본다 */
function actIndexOf(scenes: SceneSummary[], actLines: number[]): number[] {
  return scenes.map((s) => {
    let at = 0;
    actLines.forEach((line, i) => {
      if (line < s.line) at = i;
    });
    return at;
  });
}

export function storyFlow(analysis: Pick<ScriptAnalysis, "scenes" | "sections">): StoryFlow {
  const { scenes } = analysis;
  const total = scenes.reduce((sum, s) => sum + s.eighths, 0);

  // 25%·중간·75%: 그 지점이 들어 있는 씬 안에서 비율만큼 들어간 자리
  const marks: StoryFlow["marks"] = [];
  if (scenes.length > 0 && total > 0) {
    for (const [ratio, label] of [
      [0.25, "25%"],
      [0.5, "중간"],
      [0.75, "75%"],
    ] as const) {
      const target = total * ratio;
      let before = 0;
      for (let i = 0; i < scenes.length; i++) {
        const len = scenes[i].eighths;
        if (before + len >= target) {
          marks.push({ at: (i + (target - before) / len) / scenes.length, label });
          break;
        }
        before += len;
      }
    }
  }

  const named = scenes.length > 0 ? namedActPhases(analysis) : null;
  if (named) return { phases: named, source: "named", segments: segmentsOf(scenes, named), marks };

  const actLines = analysis.sections.filter((s) => s.kind === "act").map((s) => s.line);
  if (actLines.length < 2 || scenes.length === 0) return { phases: null, source: null, segments: [], marks };

  const actOf = actIndexOf(scenes, actLines);
  const last = actLines.length - 1;
  let phases: StoryPhase[];
  if (actLines.length === 4) {
    const four: StoryPhase[] = ["act-1", "act-2a", "act-2b", "act-3"];
    phases = actOf.map((a) => four[a]);
  } else {
    // 처음 막 = 1막, 마지막 막 = 3막, 가운데 막(들)은 길이의 절반에서 전반·후반으로 나눈다
    const middleTotal = scenes.reduce((sum, s, i) => (actOf[i] > 0 && actOf[i] < last ? sum + s.eighths : sum), 0);
    let middleBefore = 0;
    phases = scenes.map((s, i) => {
      if (actOf[i] === 0) return "act-1";
      if (actOf[i] === last) return "act-3";
      const phase: StoryPhase = middleBefore + s.eighths / 2 <= middleTotal / 2 ? "act-2a" : "act-2b";
      middleBefore += s.eighths;
      return phase;
    });
  }

  return { phases, source: "acts", segments: segmentsOf(scenes, phases), marks };
}

/** 이웃한 같은 구간끼리 묶는다 */
function segmentsOf(scenes: SceneSummary[], phases: (StoryPhase | null)[]): PhaseSegment[] {
  const segments: PhaseSegment[] = [];
  phases.forEach((phase, i) => {
    const prev = segments[segments.length - 1];
    if (prev && prev.phase === phase) {
      prev.scenes++;
      prev.eighths += scenes[i].eighths;
    } else {
      segments.push({ phase, scenes: 1, eighths: scenes[i].eighths });
    }
  });
  return segments;
}
