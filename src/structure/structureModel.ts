/**
 * 블레이크 스나이더의 '세이브 더 캣(Save the Cat!)' 15단계 3막 구조 데이터 모델.
 * - 각 비트 카드는 기본 명칭을 가지며 사용자가 커스텀 명칭으로 수정할 수 있다.
 * - 각 막(1막·2막·3막)마다 카드를 자유롭게 추가하거나 삭제할 수 있다.
 * - 각 비트 카드에는 시놉시스와 여러 개의 원고 씬을 등록할 수 있다.
 */
import type { SceneSummary } from "../analysis/analyze";
import type { StoryPhase } from "../analysis/storyFlow";
import { newId } from "../project/model";

export type BeatDefinition = {
  id: string;
  number: number;
  act: 1 | 2 | 3;
  defaultTitle: string;
  targetLabel: string;
  /** 권장 위치 범위 (0 ~ 100%) */
  targetRange: [number, number];
  guide: string;
};

export const SAVE_THE_CAT_BEATS: readonly BeatDefinition[] = [
  // ---------- 1막 (설정) ----------
  {
    id: "opening-image",
    number: 1,
    act: 1,
    defaultTitle: "오프닝 이미지",
    targetLabel: "0~1%",
    targetRange: [0, 2],
    guide: "영화의 첫인상이자 변화 전 주인공의 현재 상태를 보여주는 장면",
  },
  {
    id: "theme-stated",
    number: 2,
    act: 1,
    defaultTitle: "주제 제시",
    targetLabel: "5%",
    targetRange: [3, 8],
    guide: "영화 전체를 관통하는 주제(핵심 질문)가 대화나 상황으로 처음 언급되는 순간",
  },
  {
    id: "set-up",
    number: 3,
    act: 1,
    defaultTitle: "설정",
    targetLabel: "1~10%",
    targetRange: [1, 12],
    guide: "주인공의 일상과 결핍, 주변 인물, 목표를 소개하는 구간",
  },
  {
    id: "catalyst",
    number: 4,
    act: 1,
    defaultTitle: "기폭제",
    targetLabel: "10%",
    targetRange: [8, 14],
    guide: "주인공의 일상을 뒤흔들고 사건을 시작하게 만드는 결정적 사건",
  },
  {
    id: "debate",
    number: 5,
    act: 1,
    defaultTitle: "토론(구성점1)",
    targetLabel: "10~20%",
    targetRange: [10, 22],
    guide: "새로운 세계(모험)로 나아갈지 망설이고 갈등하는 구간",
  },

  // ---------- 2막 (대립) ----------
  {
    id: "break-into-two",
    number: 6,
    act: 2,
    defaultTitle: "2막 진입",
    targetLabel: "20%",
    targetRange: [18, 25],
    guide: "주인공이 스스로 선택하여 이전 세계를 떠나 본격적인 이야기로 뛰어드는 순간",
  },
  {
    id: "b-story",
    number: 7,
    act: 2,
    defaultTitle: "B 스토리",
    targetLabel: "22%",
    targetRange: [20, 28],
    guide: "주제를 일깨워 줄 새로운 인물(조력자·연인·관계)이나 서브 플롯이 시작되는 지점",
  },
  {
    id: "fun-and-games",
    number: 8,
    act: 2,
    defaultTitle: "재미와 놀이",
    targetLabel: "20~50%",
    targetRange: [20, 52],
    guide: "이 영화의 장르적 재미와 핵심 컨셉(예고편에 나올 장면들)이 본격적으로 펼쳐지는 구간",
  },
  {
    id: "midpoint",
    number: 9,
    act: 2,
    defaultTitle: "중간점",
    targetLabel: "50%",
    targetRange: [45, 55],
    guide: "가짜 승리 혹은 가짜 패배. 사건의 판도가 커지고 마감 시한(시계)이 작동하는 전환점",
  },
  {
    id: "bad-guys-close-in",
    number: 10,
    act: 2,
    defaultTitle: "악당이 다가오다",
    targetLabel: "50~75%",
    targetRange: [50, 76],
    guide: "외부의 적대 세력이 강해지고 주인공 팀 내부에서도 균열·의심이 커지는 구간",
  },
  {
    id: "all-is-lost",
    number: 11,
    act: 2,
    defaultTitle: "절망의 순간",
    targetLabel: "75%",
    targetRange: [70, 79],
    guide: "모든 것을 잃은 것 같은 가짜 패배의 순간. 스승의 부재나 가장 큰 좌절",
  },
  {
    id: "dark-night-of-the-soul",
    number: 12,
    act: 2,
    defaultTitle: "영혼의 어두운 밤(구성점2)",
    targetLabel: "75~80%",
    targetRange: [74, 82],
    guide: "좌절 끝에 진정한 깨달음(주제)과 해결의 실마리를 스스로 찾아내는 시간",
  },

  // ---------- 3막 (해결) ----------
  {
    id: "break-into-three",
    number: 13,
    act: 3,
    defaultTitle: "3막 진입",
    targetLabel: "80%",
    targetRange: [78, 85],
    guide: "A 스토리와 B 스토리의 깨달음이 합쳐져 마지막 승부를 향해 나아가는 순간",
  },
  {
    id: "finale",
    number: 14,
    act: 3,
    defaultTitle: "피날레",
    targetLabel: "80~99%",
    targetRange: [80, 99],
    guide: "주인공이 변화된 모습으로 문제를 해결하고 클라이맥스를 돌파하는 구간",
  },
  {
    id: "final-image",
    number: 15,
    act: 3,
    defaultTitle: "마지막 이미지",
    targetLabel: "99~100%",
    targetRange: [95, 100],
    guide: "오프닝 이미지와 대비되며 주인공과 세계가 어떻게 달라졌는지 보여주는 마지막 장면",
  },
];

export const ACT_META: Record<1 | 2 | 3, { title: string; colorClass: string }> = {
  1: { title: "1막 · 설정", colorClass: "act-1" },
  2: { title: "2막 · 대립", colorClass: "act-2" },
  3: { title: "3막 · 해결", colorClass: "act-3" },
};

/** 카드에 등록된 개별 씬 참조 정보 */
export type AssignedSceneRef = {
  key: string;
  sceneNumber: number;
  heading: string;
  snippet: string;
};

/** 개별 비트 카드의 사용자 입력 상태 */
export type BeatCardState = {
  id: string;
  act: 1 | 2 | 3;
  /** 커스텀 카드 명칭 */
  title: string;
  /** 기본 카드 명칭 (되돌리기 기준) */
  defaultTitle: string;
  /** 단계 설명 가이드 */
  guide: string;
  /** 카드 내 시놉시스 (여러 줄 가능) */
  synopsis: string;
  /** 예전 방식으로 카드에 등록한 씬 (읽을 때만 쓴다. 비트를 옮기거나 늘리면 range로 바뀐다) */
  scenes: AssignedSceneRef[];
  /** 비트를 놓은 구간: 시작 씬 ~ 끝 씬 (원고 씬 목록 위에 걸친다). 없으면 아직 안 놓은 비트 */
  range?: { start: AssignedSceneRef; end: AssignedSceneRef };
  /** 다른 비트 막대 안에 얹힐 때 들어가는 쪽 (왼쪽 반·오른쪽 반). 없으면 오른쪽 */
  side?: "left" | "right";
};

export type StructureBoardData = {
  format: "dropkick-structure";
  version: 1;
  template: "save-the-cat";
  beats: BeatCardState[];
};

/** "S#1. 내부. 체육관 - 밤" 또는 "#1. 내부. 체육관 - 밤" → "내부. 체육관 - 밤" */
export function cleanSceneHeading(heading: string): string {
  return heading.replace(/^\s*(?:(?:S\s*#|#)\s*\d+[A-Z]?\.?|\d+[A-Z]?\.)\s*/i, "").trim();
}

function snippetOf(text: string): string {
  return text.replace(/\s+/g, " ").trim().slice(0, 60);
}

export function makeSceneRef(scene: SceneSummary): AssignedSceneRef {
  return {
    key: newId("sref"),
    sceneNumber: scene.number,
    heading: cleanSceneHeading(scene.heading),
    snippet: snippetOf(scene.text),
  };
}

export function createDefaultStructureBoard(): StructureBoardData {
  return {
    format: "dropkick-structure",
    version: 1,
    template: "save-the-cat",
    beats: SAVE_THE_CAT_BEATS.map((b) => ({
      id: b.id,
      act: b.act,
      title: b.defaultTitle,
      defaultTitle: b.defaultTitle,
      guide: b.guide,
      synopsis: "",
      scenes: [],
    })),
  };
}

export function createCustomBeatCard(act: 1 | 2 | 3, title = "새 단계"): BeatCardState {
  return {
    id: newId("beat"),
    act,
    title,
    defaultTitle: title,
    guide: "",
    synopsis: "",
    scenes: [],
  };
}

export function serializeStructureBoard(board: StructureBoardData): string {
  return `${JSON.stringify(board, null, 2)}\n`;
}

function parseRef(raw: unknown): AssignedSceneRef | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Partial<AssignedSceneRef>;
  if (typeof r.sceneNumber !== "number" || typeof r.heading !== "string") return null;
  return {
    key: typeof r.key === "string" ? r.key : newId("sref"),
    sceneNumber: r.sceneNumber,
    heading: r.heading,
    snippet: typeof r.snippet === "string" ? r.snippet : "",
  };
}

function parseRange(raw: unknown): BeatCardState["range"] | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as { start?: unknown; end?: unknown };
  const start = parseRef(r.start);
  const end = parseRef(r.end);
  return start && end ? { start, end } : null;
}

export function parseStructureBoard(text: string): StructureBoardData {
  const fallback = createDefaultStructureBoard();
  if (!text || !text.trim()) return fallback;
  try {
    const raw = JSON.parse(text) as Partial<StructureBoardData>;
    if (!raw || !Array.isArray(raw.beats)) return fallback;

    const defById = new Map(SAVE_THE_CAT_BEATS.map((d) => [d.id, d]));
    const parsedBeats: BeatCardState[] = [];

    for (const item of raw.beats) {
      if (!item || typeof item !== "object" || typeof item.id !== "string") continue;
      const def = defById.get(item.id);
      const act: 1 | 2 | 3 =
        item.act === 1 || item.act === 2 || item.act === 3 ? item.act : (def?.act ?? 1);
      const defaultTitle =
        def?.defaultTitle ??
        (typeof item.defaultTitle === "string" && item.defaultTitle.trim()
          ? item.defaultTitle
          : "새 단계");
      const guide = typeof item.guide === "string" ? item.guide : (def?.guide ?? "");

      let rawTitle = typeof item.title === "string" && item.title.trim() ? item.title : defaultTitle;
      // 이전 기본 명칭을 새 기본 명칭으로 자동 보정
      if (item.id === "debate" && rawTitle === "고민") {
        rawTitle = "토론(구성점1)";
      } else if (item.id === "bad-guys-close-in" && rawTitle === "다가오는 악당") {
        rawTitle = "악당이 다가오다";
      } else if (item.id === "dark-night-of-the-soul" && rawTitle === "영혼의 어두운 밤") {
        rawTitle = "영혼의 어두운 밤(구성점2)";
      } else if (item.id === "final-image" && rawTitle === "파이널 이미지") {
        rawTitle = "마지막 이미지";
      }

      const scenes: AssignedSceneRef[] = Array.isArray(item.scenes)
        ? item.scenes
            .filter(
              (s): s is AssignedSceneRef =>
                Boolean(s) &&
                typeof s.key === "string" &&
                typeof s.sceneNumber === "number" &&
                typeof s.heading === "string",
            )
            .map((s) => ({
              key: s.key,
              sceneNumber: s.sceneNumber,
              heading: s.heading,
              snippet: typeof s.snippet === "string" ? s.snippet : "",
            }))
        : [];

      const range = parseRange((item as { range?: unknown }).range);
      parsedBeats.push({
        id: item.id,
        act,
        title: rawTitle,
        defaultTitle,
        guide,
        synopsis: typeof item.synopsis === "string" ? item.synopsis : "",
        scenes,
        ...(range ? { range } : {}),
        ...((item as { side?: unknown }).side === "left" || (item as { side?: unknown }).side === "right"
          ? { side: (item as { side: "left" | "right" }).side }
          : {}),
      });
    }

    return {
      format: "dropkick-structure",
      version: 1,
      template: "save-the-cat",
      beats: parsedBeats,
    };
  } catch {
    return fallback;
  }
}

/**
 * 카드에 저장된 씬 참조(AssignedSceneRef)를 현재 원고의 실제 씬(SceneSummary)과 연결한다.
 * - 앞에 새 씬이 추가되어 씬 번호가 밀려도 장소 제목과 본문 일부(snippet)로 따라간다.
 * - 같은 씬 번호 자리에서 제목만 살짝 고친 경우에도 본문이 같으면 연결을 유지한다.
 */
export function resolveSceneRef(ref: AssignedSceneRef, scenes: SceneSummary[]): SceneSummary | null {
  const valid = scenes.filter((s) => s.number > 0);
  if (valid.length === 0) return null;

  // 1. 번호와 제목이 모두 일치하는 경우
  const exact = valid.find(
    (s) => s.number === ref.sceneNumber && cleanSceneHeading(s.heading) === ref.heading,
  );
  if (exact) return exact;

  // 2. 제목이 같고 본문 앞부분도 일치하는 씬 (앞에 씬이 추가·삭제되어 번호만 밀린 경우)
  const sameHeading = valid.filter((s) => cleanSceneHeading(s.heading) === ref.heading);
  if (sameHeading.length === 1) return sameHeading[0];
  if (sameHeading.length > 1) {
    if (ref.snippet) {
      const snippetMatch = sameHeading.find((s) => snippetOf(s.text) === ref.snippet);
      if (snippetMatch) return snippetMatch;
    }
    // 번호가 가장 가까운 씬
    return sameHeading
      .slice()
      .sort((a, b) => Math.abs(a.number - ref.sceneNumber) - Math.abs(b.number - ref.sceneNumber))[0];
  }

  // 3. 씬헤딩을 수정했지만 같은 번호 자리이고 본문 앞부분이 같은 경우
  if (ref.snippet) {
    const bySnippet = valid.find((s) => snippetOf(s.text) === ref.snippet);
    if (bySnippet) return bySnippet;
  }

  return null;
}

/** 카드의 구간: 1막 / 2막 전반(중간점까지) / 2막 후반 / 3막. 3막 구조 창과 통계 색이 같은 규칙을 쓴다 */
export function beatPhaseOf(board: StructureBoardData, beat: BeatCardState): StoryPhase {
  if (beat.act === 1) return "act-1";
  if (beat.act === 3) return "act-3";
  const act2 = board.beats.filter((b) => b.act === 2);
  const midIdx = act2.findIndex((b) => b.id === "midpoint" || b.defaultTitle === "중간점");
  const cutOff = midIdx >= 0 ? midIdx : Math.floor(act2.length / 2);
  return act2.findIndex((b) => b.id === beat.id) > cutOff ? "act-2b" : "act-2a";
}

/**
 * 비트가 걸친 씬 구간 (scenes 안의 순서 번호, 시작 ≤ 끝). 안 놓았거나 씬을 찾지 못하면 null.
 * 예전 방식으로 씬을 등록한 카드는 그 씬들의 처음~끝을 구간으로 본다.
 */
export function beatRangeIndex(beat: BeatCardState, scenes: SceneSummary[]): [number, number] | null {
  const indexOf = (ref: AssignedSceneRef) => {
    const found = resolveSceneRef(ref, scenes);
    return found ? scenes.indexOf(found) : -1;
  };
  let found: number[];
  if (beat.range) found = [indexOf(beat.range.start), indexOf(beat.range.end)];
  else found = beat.scenes.map(indexOf);
  found = found.filter((i) => i >= 0);
  if (found.length === 0) return null;
  return [Math.min(...found), Math.max(...found)];
}

/** 비트를 start~end 씬에 놓는다 (예전 씬 등록은 지운다) */
export function placeBeat(board: StructureBoardData, beatId: string, start: SceneSummary, end: SceneSummary): StructureBoardData {
  return {
    ...board,
    beats: board.beats.map((b) =>
      b.id === beatId ? { ...b, scenes: [], range: { start: makeSceneRef(start), end: makeSceneRef(end) } } : b,
    ),
  };
}

/** 비트를 씬 목록에서 뺀다 (다시 막 머리줄의 남은 비트로) */
export function unplaceBeat(board: StructureBoardData, beatId: string): StructureBoardData {
  return {
    ...board,
    beats: board.beats.map((b) => {
      if (b.id !== beatId) return b;
      const { range: _range, side: _side, ...rest } = b;
      return { ...rest, scenes: [] };
    }),
  };
}

export type LaneItem = { id: string; start: number; end: number; side?: "left" | "right" };

export type BeatSide = "left" | "right";

/** 막대 하나를 그릴 자리 */
export type BeatPlacement =
  | {
      kind: "outer";
      /** 이름을 쓸 곳: 칸 전체, 또는 첫 씬에 안쪽 막대가 얹혀 있으면 비어 있는 반쪽 */
      title: "full" | BeatSide;
    }
  | {
      /** 길이가 같은 막대끼리 겹치면 품지 않고 칸을 나란히 나눈다 (lane번째 / lanes칸) */
      kind: "split";
      lane: number;
      lanes: number;
      /** 이름을 쓸 곳: 제 칸 전체, 또는 첫 씬에 안쪽 막대가 얹혀 있으면 제 칸의 왼쪽 반 */
      title: "full" | "left";
    }
  | {
      kind: "inner";
      side: BeatSide;
      /** 같은 쪽에 안쪽 막대가 또 겹치면 그 반쪽을 다시 나눈 칸 (lane번째 / lanes칸) */
      lane: number;
      lanes: number;
      /** 바깥 막대 첫 씬의 양쪽 반이 모두 차서 바깥 이름 줄 아래로 내려 시작하는지 */
      belowTitle: boolean;
      /** 나란히 나눈 막대(split) 칸 안에 얹힐 때 그 칸 (그 칸의 오른쪽 반에 들어간다) */
      column?: { lane: number; lanes: number };
    };

const overlaps = (a: { start: number; end: number }, b: { start: number; end: number }) => a.start <= b.end && b.start <= a.end;
const lengthOf = (it: LaneItem) => it.end - it.start;

/**
 * 겹친 비트 막대 배치. 늘 반듯한 네모로 그리고, 끌어 옮겨도 바깥·안쪽이 뒤바뀌지 않게 정한다.
 * - 긴 막대부터 바깥이 된다 (길이가 같으면 먼저 시작한 것, 그다음 id). 바깥끼리는 겹치지 않는다.
 * - 바깥 막대와 겹치는 막대는 안쪽: 원하는 쪽(side, 없으면 오른쪽) 반에 얹고,
 *   그쪽에 이미 겹치는 안쪽 막대가 있으면 빈 반대쪽으로, 양쪽 다 차 있으면 원하는 쪽 반을 다시 나눈다.
 * - 바깥 막대와 길이가 같은 막대는 품지 않고 둘이 칸을 좌우로 나눠 쓴다(각자 원하는 쪽, 같으면 나중 것이 반대쪽).
 * - 바깥 막대 이름은 첫 씬에서 비어 있는 반쪽에 쓴다. 양쪽이 다 차면 두 줄 이상인 안쪽 막대를 이름 줄 아래로 내리고
 *   그렇게 비운 쪽에 쓴다.
 */
export function layoutBeats(items: LaneItem[]): Map<string, BeatPlacement> {
  const order = [...items].sort(
    (a, b) => lengthOf(b) - lengthOf(a) || a.start - b.start || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
  const outers: LaneItem[] = [];
  const inners: LaneItem[] = [];
  /** 바깥 막대와 길이가 같아 칸을 나눠 쓰는 막대들 (바깥 막대 id → 무리) */
  const twins = new Map<string, LaneItem[]>();
  for (const it of order) {
    const hit = outers.filter((o) => overlaps(o, it));
    if (hit.length === 0) outers.push(it);
    else if (hit.length === 1 && lengthOf(hit[0]) === lengthOf(it)) {
      const group = twins.get(hit[0].id) ?? [hit[0]];
      group.push(it);
      twins.set(hit[0].id, group);
    } else inners.push(it);
  }
  const splitOf = new Map<string, { lane: number; lanes: number }>();
  for (const group of twins.values()) {
    if (group.length === 2) {
      const [a, b] = group;
      const opposite = (x: BeatSide): BeatSide => (x === "left" ? "right" : "left");
      const sideA: BeatSide = a.side ?? (b.side ? opposite(b.side) : "left");
      let sideB: BeatSide = b.side ?? (sideA === "left" ? "right" : "left");
      if (sideB === sideA) sideB = sideA === "left" ? "right" : "left";
      splitOf.set(a.id, { lane: sideA === "left" ? 0 : 1, lanes: 2 });
      splitOf.set(b.id, { lane: sideB === "left" ? 0 : 1, lanes: 2 });
    } else {
      const rank = (it: LaneItem) => (it.side === "left" ? 0 : it.side === "right" ? 2 : 1);
      [...group]
        .sort((x, y) => rank(x) - rank(y) || x.start - y.start || (x.id < y.id ? -1 : 1))
        .forEach((it, lane) => splitOf.set(it.id, { lane, lanes: group.length }));
    }
  }

  // 안쪽 막대: 길이 순서(긴 것 먼저)대로 쪽을 정한다
  const sideOf = new Map<string, BeatSide>();
  const placedInners: LaneItem[] = [];
  for (const it of inners) {
    const want: BeatSide = it.side ?? "right";
    const other: BeatSide = want === "left" ? "right" : "left";
    const busy = (side: BeatSide) => placedInners.some((p) => sideOf.get(p.id) === side && overlaps(p, it));
    sideOf.set(it.id, !busy(want) || busy(other) ? want : other);
    placedInners.push(it);
  }

  // 같은 쪽에서 서로 겹치는 안쪽 막대들은 그 반쪽을 다시 나눈다 (겹치는 무리마다 칸 수를 센다)
  const laneOf = new Map<string, { lane: number; lanes: number }>();
  for (const side of ["left", "right"] as BeatSide[]) {
    const list = placedInners.filter((p) => sideOf.get(p.id) === side).sort((a, b) => a.start - b.start || lengthOf(b) - lengthOf(a));
    let group: LaneItem[] = [];
    let groupEnd = -Infinity;
    const flush = () => {
      const laneEnds: number[] = [];
      const lanes = new Map<string, number>();
      for (const it of group) {
        let lane = laneEnds.findIndex((end) => end < it.start);
        if (lane < 0) {
          lane = laneEnds.length;
          laneEnds.push(it.end);
        } else laneEnds[lane] = it.end;
        lanes.set(it.id, lane);
      }
      for (const it of group) laneOf.set(it.id, { lane: lanes.get(it.id)!, lanes: laneEnds.length });
      group = [];
    };
    for (const it of list) {
      if (it.start > groupEnd) flush();
      group.push(it);
      groupEnd = Math.max(groupEnd, it.end);
    }
    flush();
  }

  const out = new Map<string, BeatPlacement>();
  const belowTitle = new Set<string>();
  const columnOf = new Map<string, { lane: number; lanes: number }>();
  for (const o of outers) {
    if (twins.has(o.id)) {
      // 칸을 나눈 막대들: 안쪽 막대는 고른 쪽 칸의 오른쪽 반에 얹고, 그 칸 이름은 왼쪽 반에 쓴다
      const group = twins.get(o.id)!;
      const span = { start: Math.min(...group.map((g) => g.start)), end: Math.max(...group.map((g) => g.end)) };
      for (const m of group) {
        const split = splitOf.get(m.id)!;
        const side: BeatSide = split.lane === 0 ? "left" : "right";
        const mine = placedInners.filter(
          (p) => overlaps(p, span) && (split.lanes === 2 ? sideOf.get(p.id) === side : split.lane === 0),
        );
        for (const p of mine) columnOf.set(p.id, { lane: split.lane, lanes: split.lanes });
        const covers = mine.some((p) => p.start <= m.start && m.start <= p.end);
        out.set(m.id, { kind: "split", ...split, title: covers ? "left" : "full" });
      }
      continue;
    }
    const atTop = placedInners.filter((p) => p.start <= o.start && o.start <= p.end);
    const sides = new Set(atTop.map((p) => sideOf.get(p.id)));
    let title: "full" | BeatSide = "full";
    if (sides.has("left") && sides.has("right")) {
      // 양쪽 반이 다 차면 두 줄 이상인 안쪽 막대를 이름 줄 아래로 내리고, 그렇게 비운 쪽에 이름을 쓴다
      for (const p of atTop) if (p.start === o.start && p.end > p.start) belowTitle.add(p.id);
      const cleared = (side: BeatSide) =>
        atTop.filter((p) => sideOf.get(p.id) === side).every((p) => belowTitle.has(p.id) || p.start < o.start);
      if (cleared("left") && cleared("right")) title = "full";
      else if (cleared("left")) title = "left";
      else if (cleared("right")) title = "right";
    } else if (sides.has("left")) title = "right";
    else if (sides.has("right")) title = "left";
    out.set(o.id, { kind: "outer", title });
  }
  for (const p of placedInners) {
    const { lane, lanes } = laneOf.get(p.id)!;
    const column = columnOf.get(p.id);
    out.set(p.id, {
      kind: "inner",
      side: column ? "right" : sideOf.get(p.id)!,
      lane,
      lanes,
      belowTitle: belowTitle.has(p.id),
      ...(column ? { column } : {}),
    });
  }
  return out;
}

/**
 * 이 배치를 허락하는지. 비트 칸의 가장 작은 크기는 반쪽(왼쪽·오른쪽)이다:
 * 길이가 같아 좌우로 나눈 칸 안에 또 다른 비트를 넣거나, 셋 이상을 나란히 나누거나,
 * 바깥 막대 한쪽 반에 안쪽 막대 둘을 겹쳐 넣으면 반보다 작아지므로 허락하지 않는다.
 */
export function beatLayoutAllowed(items: LaneItem[]): boolean {
  for (const place of layoutBeats(items).values()) {
    if (place.kind === "split" && place.lanes > 2) return false;
    if (place.kind === "inner" && (place.column || place.lanes > 1)) return false;
  }
  return true;
}

/** 비트가 다른 막대 안에 얹힐 쪽을 정한다 (null이면 지운다) */
export function setBeatSide(board: StructureBoardData, beatId: string, side: "left" | "right" | null): StructureBoardData {
  return {
    ...board,
    beats: board.beats.map((b) => {
      if (b.id !== beatId) return b;
      const { side: _side, ...rest } = b;
      return side ? { ...rest, side } : rest;
    }),
  };
}

/**
 * 끌어 놓은 비트의 쪽을 정한다. 길이가 같아 칸을 나눠 쓰는 비트가 있으면 그 비트는 반대쪽으로 비켜 준다
 * (방금 놓은 비트가 고른 쪽을 차지한다). items는 놓은 뒤의 구간.
 */
export function claimBeatSide(
  board: StructureBoardData,
  items: LaneItem[],
  beatId: string,
  side: BeatSide,
): StructureBoardData {
  const me = items.find((it) => it.id === beatId);
  let next = setBeatSide(board, beatId, side);
  if (!me) return next;
  const opposite: BeatSide = side === "left" ? "right" : "left";
  for (const it of items) {
    if (it.id !== beatId && lengthOf(it) === lengthOf(me) && overlaps(it, me)) next = setBeatSide(next, it.id, opposite);
  }
  return next;
}

/**
 * 막 머리줄에 한 줄로 들어가는 비트 칩 수. 다 들어가면 전부, 넘치면 "+N" 칩 자리를 남기고 앞에서부터 들어가는 만큼.
 * widths: 칩마다 폭(px), available: 칩 칸 폭, gap: 칩 사이 간격, moreWidth: "+N" 칩 폭
 */
export function fitChipCount(widths: number[], available: number, gap: number, moreWidth: number): number {
  const total = widths.reduce((sum, w, i) => sum + w + (i > 0 ? gap : 0), 0);
  if (total <= available) return widths.length;
  let used = moreWidth;
  let count = 0;
  for (const w of widths) {
    if (used + gap + w > available) break;
    used += gap + w;
    count++;
  }
  return count;
}

/** 아이패드·아이폰 비트 설명 칸의 ▲▼ 버튼: 시작·끝을 한 씬씩, 또는 구간째 한 씬씩 옮긴다 ("위" = 앞 씬) */
export type BeatRangeEdit = "start-up" | "start-down" | "end-up" | "end-down" | "move-up" | "move-down";

/** 버튼 하나를 누른 뒤의 구간 (씬 순서 번호). 더 갈 수 없으면 null */
export function editBeatRange(range: [number, number], edit: BeatRangeEdit, last: number): [number, number] | null {
  const [s, e] = range;
  let next: [number, number];
  switch (edit) {
    case "start-up":
      next = [s - 1, e];
      break;
    case "start-down":
      next = [s + 1, e];
      break;
    case "end-up":
      next = [s, e - 1];
      break;
    case "end-down":
      next = [s, e + 1];
      break;
    case "move-up":
      next = [s - 1, e - 1];
      break;
    case "move-down":
      next = [s + 1, e + 1];
      break;
  }
  if (next[0] < 0 || next[1] > last || next[0] > next[1]) return null;
  return next;
}
