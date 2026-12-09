/**
 * 3막 구조 화면 (블레이크 스나이더 '세이브 더 캣' 15단계 기준)
 * - 원고의 씬을 순서대로 세로로 늘어놓고, 원고의 막(#) 줄(1막·2막 전반·2막 후반·3막)로 묶는다.
 * - 막 머리줄에 그 막의 아직 놓지 않은 비트가 붙어 있다. 끌어서 씬 옆에 놓으면 비트 막대가 된다.
 * - 막대 위·아래 끝을 끌면 구간이 늘고 줄며, 가운데를 끌면 통째로 옮긴다. 겹치는 비트는 옆 줄에 놓인다.
 * - 막대를 누르면 오른쪽에 그 비트의 설명과 메모(시놉시스)가 열린다.
 * 끌기는 포인터 이벤트로 직접 한다 (맥 앱은 HTML 끌어 놓기가 동작하지 않는다).
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { type SceneSummary, type SectionSummary } from "../analysis/analyze";
import { PHASE_LABEL, namedActPhases, type StoryPhase } from "../analysis/storyFlow";
import {
  SAVE_THE_CAT_BEATS,
  beatPhaseOf,
  beatRangeIndex,
  cleanSceneHeading,
  createCustomBeatCard,
  createDefaultStructureBoard,
  editBeatRange,
  fitChipCount,
  layoutBeats,
  parseStructureBoard,
  placeBeat,
  claimBeatSide,
  beatLayoutAllowed,
  serializeStructureBoard,
  unplaceBeat,
  type BeatCardState,
  type BeatRangeEdit,
  type LaneItem,
  type StructureBoardData,
} from "./structureModel";
import { Info } from "../settings/settingsUi";
import { IS_IPHONE, IS_TOUCH_DEVICE } from "../platform";
import { BEAT_EXAMPLES, EXAMPLE_FILMS, PHASE_GUIDES, STRUCTURE_INFO } from "./beatExamples";

type Props = {
  text: string;
  scenes: SceneSummary[];
  /** 원고의 막·장 줄 (씬을 막으로 묶는 데 쓴다) */
  sections: SectionSummary[];
  totalPages: number;
  runtimeMinutes: number;
  onChange: (nextText: string) => void;
  onSelectScene: (line: number) => void;
};

const PHASES: StoryPhase[] = ["act-1", "act-2a", "act-2b", "act-3"];
/** 막 머리줄의 가장 낮은 높이 (남은 비트가 많으면 여러 줄로 늘어난다) */
const HEAD_H = 36;
/** 머리줄 비트 칩 사이 간격 (panels.css .beat-head-chips gap) */
const CHIP_GAP = 4;
const ROW_H = 32;
/** 막(1막·2막 전반…) 카드 사이 간격 */
const GROUP_GAP = 14;
/** 안에 얹힌 비트와 바깥 막대 가장자리 사이 */
const NEST_INSET = 6;
/** 안에 얹힌 비트와 바깥 막대 위·아래 사이 */
const NEST_GAP_Y = 4;
/** 바깥 막대 이름 한 줄 높이 (같은 씬에서 시작한 안쪽 막대는 이만큼 아래에서 시작) */
const BAR_TITLE_H = 21;
const DRAG_START_PX = 6;
/** 손가락: 칩·막대를 이만큼 누르고 있어야 끌기가 시작된다 (그냥 쓸면 목록 스크롤) */
const TOUCH_HOLD_MS = 350;
/** 끄는 중 손가락이 목록 위·아래 끝 이 안에 있으면 목록이 따라 움직인다 */
const AUTO_SCROLL_EDGE = 48;

type Row =
  | {
      kind: "head";
      key: string;
      phase: StoryPhase | null;
      top: number;
      scenes: number;
      eighths: number;
      chips: BeatCardState[];
    }
  | {
      kind: "scene";
      scene: SceneSummary;
      index: number;
      phase: StoryPhase | null;
      top: number;
    }
  | { kind: "empty"; phase: StoryPhase; top: number };

type Press =
  | { kind: "place"; beatId: string; x: number; y: number }
  | {
      kind: "move";
      beatId: string;
      range: [number, number];
      grab: number;
      x: number;
      y: number;
    }
  | {
      kind: "resize";
      beatId: string;
      edge: "start" | "end";
      range: [number, number];
      x: number;
      y: number;
    };

type Drag = {
  press: Press;
  x: number;
  y: number;
  /** 손가락 아래 씬 (순서 번호) */
  over: number | null;
  /** 옮기거나 늘리는 중인 구간 */
  preview: [number, number] | null;
  /** 다른 막대 안에 얹힐 때 들어갈 쪽 (손가락이 비트 칸의 왼쪽 반이면 왼쪽). 놓기·옮기기만 */
  side: "left" | "right" | null;
  /** 여기에 놓으면 비트 칸이 반쪽보다 작아져서 놓을 수 없음 */
  blocked: boolean;
};

/** 씬 쪽 수: 반올림한 정수, 내용이 있으면 1쪽 이상 */
function pageCount(eighths: number): number {
  return eighths > 0 ? Math.max(1, Math.round(eighths / 8)) : 0;
}

/** 메모 칸: 글이 늘면 그만큼 커진다 (최대 높이는 CSS max-height) */
function growToFit(el: HTMLTextAreaElement | null) {
  if (!el) return;
  el.style.height = "auto";
  el.style.height = `${el.scrollHeight + 2}px`;
  el.style.overflowY = el.scrollHeight + 2 > 220 ? "auto" : "hidden";
}

const defOf = (id: string) => SAVE_THE_CAT_BEATS.find((d) => d.id === id);

export function StructureBoardView({ text, scenes, sections, runtimeMinutes, onChange, onSelectScene }: Props) {
  const board = useMemo(() => parseStructureBoard(text), [text]);
  const validScenes = useMemo(() => scenes.filter((s) => s.number > 0), [scenes]);
  const updateBoard = (updater: (prev: StructureBoardData) => StructureBoardData) =>
    onChange(serializeStructureBoard(updater(board)));

  const [selectedId, setSelectedIdState] = useState<string | null>(null);
  /** 위 색 막대에서 고른 막 구간 (설명 칸에 막 설명). 비트를 고르면 풀린다 */
  const [selectedPhase, setSelectedPhase] = useState<StoryPhase | null>(null);
  const setSelectedId = (id: string | null) => {
    setSelectedIdState(id);
    if (id) setSelectedPhase(null);
  };
  const [listScroll, setListScroll] = useState(0);
  const [confirmReset, setConfirmReset] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [drag, setDrag] = useState<Drag | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const lanesRef = useRef<HTMLDivElement>(null);
  /** 막 머리줄마다 실제 높이 (남은 비트가 여러 줄로 놓이면 높아진다) */
  const [headHeights, setHeadHeights] = useState<Record<string, number>>({});
  /** 막 머리줄마다 한 줄에 보이는 비트 칩 수 (넘치는 칩은 "+N"으로 접는다). 없으면 전부 */
  const [chipFit, setChipFit] = useState<Record<string, number>>({});
  /** "+N"을 눌러 펼친 막 머리줄 */
  const [moreHead, setMoreHead] = useState<string | null>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  /** 손가락: 칩을 한 번 눌러 고른 비트. 씬 줄을 누르면 거기에 놓인다 */
  const [picked, setPicked] = useState<string | null>(null);
  /** 씬 줄 우클릭(손가락은 꾹 누르기) 메뉴 */
  const [sceneMenu, setSceneMenu] = useState<{ x: number; y: number; index: number } | null>(null);
  /** 잠깐 보이는 안내 ("여기에는 놓을 수 없어요" 등) */
  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 2600);
    return () => window.clearTimeout(t);
  }, [notice]);
  // 씬 줄 메뉴는 바깥을 누르거나 Esc로 닫는다
  useEffect(() => {
    if (!sceneMenu) return;
    const close = () => setSceneMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSceneMenu(null);
    };
    window.addEventListener("click", close);
    window.addEventListener("keydown", onKey);
    window.addEventListener("blur", close);
    return () => {
      window.removeEventListener("click", close);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("blur", close);
    };
  }, [sceneMenu]);
  const [focusTitle, setFocusTitle] = useState(false);

  // ⋯ 메뉴는 바깥을 누르거나 Esc로 닫는다
  useEffect(() => {
    if (!moreOpen) return;
    const close = (e: MouseEvent) => {
      const el = e.target as Element | null;
      if (!el?.closest?.(".structure-more")) setMoreOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMoreOpen(false);
    };
    window.addEventListener("mousedown", close);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", close);
      window.removeEventListener("keydown", onKey);
    };
  }, [moreOpen]);

  // 펼친 "+N" 목록도 바깥을 누르거나 Esc로 닫는다
  useEffect(() => {
    if (!moreHead) return;
    const close = (e: MouseEvent) => {
      const el = e.target as Element | null;
      if (!el?.closest?.(".beat-more-chips")) setMoreHead(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMoreHead(null);
    };
    window.addEventListener("mousedown", close);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", close);
      window.removeEventListener("keydown", onKey);
    };
  }, [moreHead]);

  useEffect(() => {
    if (!focusTitle) return;
    titleRef.current?.focus();
    titleRef.current?.select();
    setFocusTitle(false);
  }, [focusTitle]);

  // 씬마다 막 (원고의 # 1막·2막 전반… 줄)
  const scenePhase = useMemo(() => {
    const all = namedActPhases({ scenes, sections });
    const byLine = new Map<number, StoryPhase | null>();
    scenes.forEach((s, i) => byLine.set(s.line, all ? all[i] : null));
    return validScenes.map((s) => byLine.get(s.line) ?? null);
  }, [scenes, sections, validScenes]);

  const phaseOfBeat = useMemo(() => {
    const map = new Map<string, StoryPhase>();
    for (const b of board.beats) map.set(b.id, beatPhaseOf(board, b));
    return map;
  }, [board]);

  // 놓은 비트의 구간
  const ranges = useMemo(() => {
    const map = new Map<string, [number, number]>();
    for (const b of board.beats) {
      const r = beatRangeIndex(b, validScenes);
      if (r) map.set(b.id, r);
    }
    return map;
  }, [board.beats, validScenes]);

  // 세로 줄: 막 머리줄 + 씬 줄. 원고에 없는 막은 끝에 빈 막으로 보여 준다 (그 막의 비트를 놓을 수 있게)
  const rows = useMemo(() => {
    const out: Row[] = [];
    let top = 0;
    const chipsShown = new Set<StoryPhase>();
    const unplaced = (phase: StoryPhase) =>
      board.beats.filter((b) => !ranges.has(b.id) && phaseOfBeat.get(b.id) === phase);
    const head = (phase: StoryPhase | null, from: number) => {
      let count = 0;
      let eighths = 0;
      for (let i = from; i < validScenes.length && scenePhase[i] === phase; i++) {
        count++;
        eighths += validScenes[i].eighths;
      }
      const chips = phase && !chipsShown.has(phase) ? unplaced(phase) : [];
      if (phase) chipsShown.add(phase);
      const key = `${phase ?? "none"}-${from}`;
      if (out.length > 0) top += GROUP_GAP;
      out.push({
        kind: "head",
        key,
        phase,
        top,
        scenes: count,
        eighths,
        chips,
      });
      top += Math.max(HEAD_H, headHeights[key] ?? 0);
    };
    validScenes.forEach((scene, i) => {
      if (i === 0 || scenePhase[i] !== scenePhase[i - 1]) head(scenePhase[i], i);
      out.push({ kind: "scene", scene, index: i, phase: scenePhase[i], top });
      top += ROW_H;
    });
    for (const phase of PHASES) {
      if (chipsShown.has(phase)) continue;
      head(phase, validScenes.length);
      out.push({ kind: "empty", phase, top });
      top += ROW_H;
    }
    // 막마다 카드: 머리줄 위에서 다음 막 머리줄 앞(간격 빼고)까지
    const heads = out.filter((r): r is Extract<Row, { kind: "head" }> => r.kind === "head");
    const groups = heads.map((h, i) => ({
      key: h.key,
      phase: h.phase,
      top: h.top,
      bottom: i + 1 < heads.length ? heads[i + 1].top - GROUP_GAP : top,
    }));
    return { list: out, groups, height: top };
  }, [board.beats, ranges, phaseOfBeat, scenePhase, validScenes, headHeights]);

  // 머리줄 높이를 재서 아래 줄 위치에 반영한다 (높이가 바뀔 때만 다시 그린다)
  useLayoutEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const measured: Record<string, number> = {};
    el.querySelectorAll<HTMLElement>(".beat-head[data-key]").forEach((h) => {
      measured[h.dataset.key!] = h.offsetHeight;
    });
    const keys = Object.keys(measured);
    const same = keys.length === Object.keys(headHeights).length && keys.every((k) => headHeights[k] === measured[k]);
    if (!same) setHeadHeights(measured);

    // 비트 칩이 두 줄이 되지 않게: 한 줄에 들어가는 만큼만 보이고 나머지는 "+N" (숨긴 재기용 줄로 폭을 잰다)
    const fit: Record<string, number> = {};
    el.querySelectorAll<HTMLElement>(".beat-head[data-key]").forEach((h) => {
      const box = h.querySelector<HTMLElement>(".beat-head-chips");
      const measure = h.querySelector<HTMLElement>(".beat-chips-measure");
      if (!box || !measure) return;
      const items = Array.from(measure.children) as HTMLElement[];
      const more = items.pop();
      fit[h.dataset.key!] = fitChipCount(
        items.map((c) => c.offsetWidth),
        box.clientWidth,
        CHIP_GAP,
        more?.offsetWidth ?? 32,
      );
    });
    const fitKeys = Object.keys(fit);
    const sameFit = fitKeys.length === Object.keys(chipFit).length && fitKeys.every((k) => chipFit[k] === fit[k]);
    if (!sameFit) setChipFit(fit);
  });

  // 창 폭이 바뀌면 머리줄 칩이 다시 줄을 바꾸므로 다시 잰다
  const [, setWidthTick] = useState(0);
  useEffect(() => {
    const el = listRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setWidthTick((n) => n + 1));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const sceneTop = useMemo(() => {
    const tops: number[] = [];
    for (const r of rows.list) if (r.kind === "scene") tops[r.index] = r.top;
    return tops;
  }, [rows]);

  // 손가락 높이 → 그 높이의 씬 (머리줄·빈 줄이면 가장 가까운 씬)
  const sceneAtY = (clientY: number): number | null => {
    const el = listRef.current;
    if (!el || validScenes.length === 0) return null;
    const y = clientY - el.getBoundingClientRect().top + el.scrollTop;
    let best = 0;
    let bestDist = Infinity;
    sceneTop.forEach((top, i) => {
      const dist = y < top ? top - y : y >= top + ROW_H ? y - (top + ROW_H) + 1 : 0;
      if (dist < bestDist) {
        bestDist = dist;
        best = i;
      }
    });
    return best;
  };

  const previewFor = (press: Press, over: number): [number, number] | null => {
    const last = validScenes.length - 1;
    if (press.kind === "move") {
      const len = press.range[1] - press.range[0];
      const start = Math.max(0, Math.min(last - len, press.range[0] + over - press.grab));
      return [start, start + len];
    }
    if (press.kind === "resize") {
      return press.edge === "start"
        ? [Math.min(over, press.range[1]), press.range[1]]
        : [press.range[0], Math.max(over, press.range[0])];
    }
    return [over, over];
  };

  /** 손가락이 비트 칸의 왼쪽 반이면 왼쪽, 오른쪽 반이면 오른쪽 (다른 막대 안에 얹힐 때 쓰는 쪽) */
  const sideAt = (press: Press, clientX: number): "left" | "right" | null => {
    if (press.kind === "resize") return null;
    const rect = lanesRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return "right";
    return clientX < rect.left + rect.width / 2 ? "left" : "right";
  };

  /** 놓은 뒤의 판 (구간·쪽 반영) */
  const dropResult = (
    prev: StructureBoardData,
    press: Press,
    p: [number, number],
    side: "left" | "right" | null,
  ): StructureBoardData => {
    const same = press.kind !== "place" && p[0] === press.range[0] && p[1] === press.range[1];
    let next = same ? prev : placeBeat(prev, press.beatId, validScenes[p[0]], validScenes[p[1]]);
    // 다른 막대 안에 얹히면 놓은 쪽(왼쪽 반·오른쪽 반)에 들어간다
    if (side) next = claimBeatSide(next, placedItems(next), press.beatId, side);
    return next;
  };

  /** 판의 놓인 비트들 (씬 순서 번호 구간 + 쪽) */
  const placedItems = (b: StructureBoardData): LaneItem[] =>
    b.beats.flatMap((beat) => {
      const r = beatRangeIndex(beat, validScenes);
      return r ? [{ id: beat.id, start: r[0], end: r[1], side: beat.side }] : [];
    });

  // 끌기: 6px 넘게 움직여야 시작한다. 버튼이 떼어진 채 움직이면(탭 보정) 끝낸다.
  const startPress = (e: ReactPointerEvent, press: Press) => {
    if (e.button !== 0) return;
    if (e.pointerType === "touch") return holdThenPress(e, press);
    e.preventDefault();
    runPress(press, false);
  };

  /** 손가락을 떼면(끌지 않았으면) 하는 일: 칩은 고르기(씬 줄을 누르면 놓임), 막대는 설명 열기 */
  const tapPress = (press: Press) => {
    if (press.kind === "place") {
      setPicked((p) => (p === press.beatId ? null : press.beatId));
      setSelectedId(null);
      setSelectedPhase(null);
    } else {
      setPicked(null);
      setSelectedId(press.beatId);
    }
  };

  /** 손가락: 잠깐 누르고 있어야 끌기. 그 전에 움직이면 목록 스크롤, 그냥 떼면 탭 */
  const holdThenPress = (e: ReactPointerEvent, press: Press) => {
    const id = e.pointerId;
    const x0 = e.clientX;
    const y0 = e.clientY;
    const cleanup = () => {
      window.clearTimeout(timer);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cleanup);
    };
    const move = (ev: PointerEvent) => {
      if (ev.pointerId === id && Math.hypot(ev.clientX - x0, ev.clientY - y0) > 10) cleanup();
    };
    const up = (ev: PointerEvent) => {
      if (ev.pointerId !== id) return;
      cleanup();
      tapPress(press);
    };
    const timer = window.setTimeout(() => {
      cleanup();
      // 들어 올린 것을 바로 보여 준다
      setDrag({ press: { ...press, x: x0, y: y0 }, x: x0, y: y0, over: null, preview: null, side: null, blocked: false });
      runPress({ ...press, x: x0, y: y0 }, true);
    }, TOUCH_HOLD_MS);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cleanup);
  };

  const runPress = (press: Press, touch: boolean) => {
    let current: Drag | null = null;
    let last: PointerEvent | null = null;
    // 손가락으로 끄는 동안은 화면이 스크롤되지 않게 한다
    const noScroll = (ev: TouchEvent) => ev.preventDefault();
    if (touch) window.addEventListener("touchmove", noScroll, { passive: false });
    const update = (ev: PointerEvent) => {
      const over = sceneAtY(ev.clientY);
      const preview = over === null ? null : previewFor(press, over);
      const side = sideAt(press, ev.clientX);
      const blocked = preview !== null && !beatLayoutAllowed(placedItems(dropResult(board, press, preview, side)));
      current = { press, x: ev.clientX, y: ev.clientY, over, preview, side, blocked };
      setDrag(current);
    };
    const move = (ev: PointerEvent) => {
      if ((ev.buttons & 1) === 0 && ev.pointerType !== "touch") return finish(ev);
      last = ev;
      if (!current && Math.hypot(ev.clientX - press.x, ev.clientY - press.y) < DRAG_START_PX) return;
      update(ev);
    };
    // 손가락(마우스)이 목록 위·아래 끝에 있으면 목록을 따라 움직인다 (먼 씬까지 끌 수 있게)
    const autoScroll = window.setInterval(() => {
      const el = listRef.current;
      if (!current || !last || !el) return;
      const rect = el.getBoundingClientRect();
      const step =
        last.clientY < rect.top + AUTO_SCROLL_EDGE ? -12 : last.clientY > rect.bottom - AUTO_SCROLL_EDGE ? 12 : 0;
      if (step === 0) return;
      const before = el.scrollTop;
      el.scrollTop += step;
      if (el.scrollTop !== before) update(last);
    }, 30);
    const stop = () => {
      window.clearInterval(autoScroll);
      window.removeEventListener("touchmove", noScroll);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", cancel);
      setDrag(null);
    };
    const finish = (_ev: PointerEvent) => {
      stop();
      if (!current) {
        if (touch) tapPress(press);
        else setSelectedId(press.beatId);
        return;
      }
      // 끌기를 마치면 펼쳐 둔 "+N" 목록은 닫는다 (남은 비트가 바뀌어 엉뚱하게 다시 열리지 않게)
      setMoreHead(null);
      setPicked(null);
      const p = current.preview;
      if (!p) return;
      // 비트 칸이 반쪽보다 작아지는 자리면 놓지 않는다 (원래대로)
      if (current.blocked) return;
      const { side } = current;
      updateBoard((prev) => dropResult(prev, press, p, side));
      setSelectedId(press.beatId);
    };
    const cancel = () => stop();
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", cancel);
  };

  /** 씬 하나에 비트를 놓는다 (손가락으로 고른 칩, 씬 줄 메뉴). 놓을 수 없는 자리면 알려 주고 그대로 */
  const placeAt = (beatId: string, index: number) => {
    const next = dropResult(board, { kind: "place", beatId, x: 0, y: 0 }, [index, index], "right");
    if (!beatLayoutAllowed(placedItems(next))) {
      setNotice("여기에는 놓을 수 없어요 (칸은 반쪽까지만 나눠요)");
      return;
    }
    updateBoard(() => next);
    setPicked(null);
    setSelectedId(beatId);
  };

  /** 비트 설명 칸의 ▲▼·왼쪽/오른쪽 (아이패드·아이폰) */
  const editRange = (beatId: string, edit: BeatRangeEdit) => {
    const range = ranges.get(beatId);
    if (!range) return;
    const nextRange = editBeatRange(range, edit, validScenes.length - 1);
    if (!nextRange) return;
    const next = placeBeat(board, beatId, validScenes[nextRange[0]], validScenes[nextRange[1]]);
    if (!beatLayoutAllowed(placedItems(next))) {
      setNotice("여기에는 놓을 수 없어요 (칸은 반쪽까지만 나눠요)");
      return;
    }
    updateBoard(() => next);
  };
  const setSide = (beatId: string, side: "left" | "right") => {
    const next = claimBeatSide(board, placedItems(board), beatId, side);
    if (!beatLayoutAllowed(placedItems(next))) {
      setNotice("여기에는 놓을 수 없어요 (칸은 반쪽까지만 나눠요)");
      return;
    }
    updateBoard(() => next);
  };

  // 끄는 중에는 새 구간·새 자리를 미리 보여 준다 (칩을 끄는 중이면 놓일 자리에 점선 막대)
  const bars = useMemo(() => {
    type BarItem = LaneItem & { beat: BeatCardState; ghost: boolean; side: "left" | "right" };
    const sideOf = (b: BeatCardState) => (drag?.press.beatId === b.id && drag.side ? drag.side : (b.side ?? "right"));
    const items: BarItem[] = board.beats
      .filter((b) => ranges.has(b.id))
      .map((b) => {
        const preview =
          drag?.preview && !drag.blocked && drag.press.beatId === b.id && drag.press.kind !== "place"
            ? drag.preview
            : null;
        const [start, end] = preview ?? ranges.get(b.id)!;
        return { id: b.id, start, end, beat: b, ghost: false, side: sideOf(b) };
      });
    if (drag?.press.kind === "place" && drag.preview && !drag.blocked) {
      const beat = board.beats.find((b) => b.id === drag.press.beatId);
      if (beat)
        items.push({
          id: beat.id,
          start: drag.preview[0],
          end: drag.preview[1],
          beat,
          ghost: true,
          side: sideOf(beat),
        });
    }
    // 끄는 중: 길이가 같은 짝은 고른 쪽의 반대로 비켜 보여 준다 (놓으면 claimBeatSide로 그대로 저장)
    const dragged = drag?.side && !drag.blocked ? items.find((it) => it.id === drag.press.beatId) : undefined;
    if (dragged && drag?.side) {
      const opposite = drag.side === "left" ? "right" : "left";
      for (const it of items)
        if (it.id !== dragged.id && it.end - it.start === dragged.end - dragged.start && it.start <= dragged.end && dragged.start <= it.end)
          it.side = opposite;
    }
    // 겹친 막대: 긴 막대가 바깥, 나머지는 그 안 왼쪽·오른쪽 반에 얹는다 (layoutBeats)
    return { items, layout: layoutBeats(items) };
  }, [board, ranges, drag]);

  const addBeat = (act: 1 | 2 | 3) => {
    const card = createCustomBeatCard(act, "새 비트");
    updateBoard((prev) => {
      const beats = [...prev.beats];
      let at = beats.length;
      for (let i = beats.length - 1; i >= 0; i--) {
        if (beats[i].act <= act) {
          at = i + 1;
          break;
        }
      }
      if (!beats.some((b) => b.act <= act)) at = 0;
      beats.splice(at, 0, card);
      return { ...prev, beats };
    });
    setSelectedId(card.id);
    setFocusTitle(true);
    setMoreOpen(false);
  };

  const deleteBeat = (id: string) => {
    updateBoard((prev) => ({
      ...prev,
      beats: prev.beats.filter((b) => b.id !== id),
    }));
    if (selectedId === id) setSelectedId(null);
  };

  const updateBeat = (id: string, patch: Partial<BeatCardState>) =>
    updateBoard((prev) => ({
      ...prev,
      beats: prev.beats.map((b) => (b.id === id ? { ...b, ...patch } : b)),
    }));

  const selected = board.beats.find((b) => b.id === selectedId) ?? null;
  const choosePhase = (phase: StoryPhase) => {
    setSelectedIdState(null);
    setSelectedPhase((p) => (p === phase ? null : phase));
  };
  const dropRow = drag?.press.kind === "place" && !drag.blocked ? (drag.preview?.[0] ?? null) : null;
  /** 놓을 수 없는 자리: 그 구간 씬 줄을 붉게 */
  const blockedRange = drag?.blocked && drag.preview ? drag.preview : null;
  const dragBeat = drag ? board.beats.find((b) => b.id === drag.press.beatId) : null;

  const renderHead = (row: Extract<Row, { kind: "head" }>, pinTop?: number) => (
    <div
      key={pinTop === undefined ? `h-${row.key}` : `pin-${row.key}`}
      data-key={pinTop === undefined ? row.key : undefined}
      className={`beat-head phase-${row.phase ?? "none"}${pinTop === undefined ? "" : " pinned"}${
        moreHead === row.key ? " more-open" : ""
      }`}
      style={{ top: pinTop ?? row.top, minHeight: HEAD_H }}
    >
      <span className="beat-head-title">{row.phase ? `# ${PHASE_LABEL[row.phase]}` : "막 미지정"}</span>
      {row.scenes > 0 && (
        <span className="beat-head-meta">
          씬 {row.scenes} 페이지 {pageCount(row.eighths)}
        </span>
      )}
      <span className="beat-head-chips">
        {(() => {
          const shown = Math.min(chipFit[row.key] ?? row.chips.length, row.chips.length);
          const hidden = row.chips.slice(shown);
          // 이 막 머리줄이 위에 붙어 있으면 붙은 머리줄에서, 아니면 목록의 머리줄에서 펼친다
          const open = moreHead === row.key && (pinTop !== undefined) === (pinned?.head.key === row.key);
          return (
            <>
              {row.chips.slice(0, shown).map(chip)}
              {hidden.length > 0 && (
                <span className="beat-more-chips">
                  <button
                    type="button"
                    className={`beat-chip-more${moreHead === row.key ? " open" : ""}`}
                    title={hidden.map((b) => b.title).join(", ")}
                    aria-expanded={moreHead === row.key}
                    onClick={() => setMoreHead((k) => (k === row.key ? null : row.key))}
                  >
                    +{hidden.length}
                  </button>
                  {open && !drag && <span className="beat-more-pop">{hidden.map(chip)}</span>}
                </span>
              )}
            </>
          );
        })()}
        {row.phase && row.chips.length === 0 && <span className="beat-head-done">비트 모두 놓음 ✓</span>}
        {pinTop === undefined && (
          <span className="beat-chips-measure" aria-hidden="true">
            {row.chips.map((b) => (
              <span key={b.id} className="beat-chip">
                <span aria-hidden="true">⠿</span> {b.title}
                {!defOf(b.id) && <span className="beat-chip-delete">×</span>}
              </span>
            ))}
            <span className="beat-chip-more">+{row.chips.length}</span>
          </span>
        )}
      </span>
    </div>
  );

  // 내려 읽는 동안 지금 막의 머리줄을 목록 위에 붙여 둔다 (다음 막 머리줄이 오면 밀려 올라감)
  const pinned = (() => {
    const heads = rows.list.filter((r): r is Extract<Row, { kind: "head" }> => r.kind === "head");
    let at = -1;
    for (let i = 0; i < heads.length; i++) if (heads[i].top <= listScroll) at = i;
    if (at < 0 || heads[at].top === listScroll || listScroll <= 0) return null;
    const head = heads[at];
    const h = Math.max(HEAD_H, headHeights[head.key] ?? 0);
    const next = heads[at + 1];
    const offset = next ? Math.min(0, next.top - listScroll - h) : 0;
    return { head, offset };
  })();

  const chip = (b: BeatCardState) => (
    <button
      key={b.id}
      type="button"
      className={`beat-chip phase-${phaseOfBeat.get(b.id)}${drag?.press.beatId === b.id ? " dragging" : ""}${picked === b.id ? " picked" : ""}`}
      title={IS_TOUCH_DEVICE ? `${b.title} — 눌러서 고른 뒤 씬을 누르거나, 꾹 눌러 끌어 놓으세요` : `${b.title} — 끌어서 씬 옆에 놓으세요`}
      data-no-longpress
      onPointerDown={(e) =>
        startPress(e, {
          kind: "place",
          beatId: b.id,
          x: e.clientX,
          y: e.clientY,
        })
      }
    >
      <span aria-hidden="true">⠿</span> {b.title}
      {!defOf(b.id) && (
        <span
          role="button"
          tabIndex={-1}
          className="beat-chip-delete"
          aria-label={`${b.title} 지우기`}
          title="이 비트 지우기"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            deleteBeat(b.id);
          }}
        >
          ×
        </span>
      )}
    </button>
  );

  return (
    <main className="structure-view">
      <header className="structure-timeline-card">
        <div className="structure-timeline-head">
          <span className="structure-timeline-title">
            <strong>3막 구조</strong>
            <Info text={STRUCTURE_INFO} />
          </span>
          <div className="structure-timeline-actions">
            <span className="structure-timeline-summary">
              씬 {validScenes.length}개 · 예상 <strong>{runtimeMinutes}</strong>분
            </span>
            {confirmReset ? (
              <span className="structure-reset-confirm">
                <span>기본값으로 초기화할까요?</span>
                <button
                  type="button"
                  className="structure-reset-yes"
                  onClick={() => {
                    onChange(serializeStructureBoard(createDefaultStructureBoard()));
                    setSelectedId(null);
                    setConfirmReset(false);
                  }}
                >
                  초기화
                </button>
                <button type="button" className="structure-reset-no" onClick={() => setConfirmReset(false)}>
                  취소
                </button>
              </span>
            ) : (
              <span className="structure-more">
                <button
                  type="button"
                  className="structure-more-btn"
                  aria-label="3막 구조 메뉴"
                  aria-haspopup="menu"
                  aria-expanded={moreOpen}
                  title="더 보기"
                  onClick={() => setMoreOpen((v) => !v)}
                >
                  ⋯
                </button>
                {moreOpen && (
                  <span className="structure-more-menu" role="menu">
                    <button type="button" role="menuitem" onClick={() => addBeat(1)}>
                      + 1막에 새 비트
                    </button>
                    <button type="button" role="menuitem" onClick={() => addBeat(2)}>
                      + 2막에 새 비트
                    </button>
                    <button type="button" role="menuitem" onClick={() => addBeat(3)}>
                      + 3막에 새 비트
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      title="세이브 더 캣 15단계 기본 구조로 초기화합니다"
                      onClick={() => {
                        setMoreOpen(false);
                        setConfirmReset(true);
                      }}
                    >
                      ↺ 3막 구조 초기화…
                    </button>
                  </span>
                )}
              </span>
            )}
          </div>
        </div>
        <div className="structure-timeline-track">
          <button
            type="button"
            className={`timeline-seg seg-act1${selectedPhase === "act-1" ? " selected" : ""}`}
            style={{ flex: 20 }}
            title="이 막 설명 보기"
            onClick={() => choosePhase("act-1")}
          >
            <span>1막 · 설정</span>
          </button>
          <button
            type="button"
            className={`timeline-seg seg-act2a${selectedPhase === "act-2a" ? " selected" : ""}`}
            style={{ flex: 30 }}
            title="이 막 설명 보기"
            onClick={() => choosePhase("act-2a")}
          >
            <span>2막 전반 · 재미와 놀이 (상승의 구간)</span>
          </button>
          <button
            type="button"
            className={`timeline-seg seg-act2b${selectedPhase === "act-2b" ? " selected" : ""}`}
            style={{ flex: 30 }}
            title="이 막 설명 보기"
            onClick={() => choosePhase("act-2b")}
          >
            <span>2막 후반 · 위기 고조 (하강의 구간)</span>
          </button>
          <button
            type="button"
            className={`timeline-seg seg-act3${selectedPhase === "act-3" ? " selected" : ""}`}
            style={{ flex: 20 }}
            title="이 막 설명 보기"
            onClick={() => choosePhase("act-3")}
          >
            <span>3막 · 해결</span>
          </button>
        </div>
      </header>

      <div className="structure-board-body beat-board">
        <div
          className="beat-list"
          ref={listRef}
          onClick={(e) => {
            const el = e.target as HTMLElement;
            if (el === e.currentTarget || el.classList.contains("beat-list-inner")) {
              setSelectedId(null);
              setSelectedPhase(null);
            }
          }}
          onScroll={(e) =>
            setListScroll(
              e.currentTarget.scrollTop -
                (listRef.current?.querySelector<HTMLElement>(".beat-list-inner")?.offsetTop ?? 0),
            )
          }
        >
          {pinned && <div className="beat-head-pin">{renderHead(pinned.head, pinned.offset)}</div>}
          {validScenes.length === 0 && (
            <p className="beat-list-hint">아직 원고에 씬헤딩(⌘1)이 없습니다. 씬을 쓰면 여기에 순서대로 늘어섭니다.</p>
          )}
          <div className="beat-list-inner" style={{ height: rows.height }}>
            {rows.groups.map((g) => (
              <div
                key={`g-${g.key}`}
                className={`beat-group phase-${g.phase ?? "none"}`}
                style={{ top: g.top, height: g.bottom - g.top }}
                aria-hidden="true"
              />
            ))}
            {rows.list.map((row) => {
              if (row.kind === "head") return renderHead(row);
              if (row.kind === "empty") {
                return (
                  <div key={`e-${row.phase}`} className="beat-empty" style={{ top: row.top, height: ROW_H }}>
                    원고에 '# {PHASE_LABEL[row.phase]}'을 쓰면 씬 자동 배치
                  </div>
                );
              }
              const { scene, index } = row;
              return (
                <button
                  key={scene.line}
                  type="button"
                  className={`beat-row phase-${row.phase ?? "none"}${dropRow === index ? " drop-target" : ""}${blockedRange && blockedRange[0] <= index && index <= blockedRange[1] ? " drop-blocked" : ""}${picked ? " pick-target" : ""}`}
                  style={{ top: row.top, height: ROW_H }}
                  title={picked ? "여기에 놓기" : "해당 씬으로 이동"}
                  onClick={() => (picked ? placeAt(picked, index) : onSelectScene(scene.line))}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setSceneMenu({ x: e.clientX, y: e.clientY, index });
                  }}
                >
                  <span className="scene-number">{scene.number}.</span>
                  <span className="beat-row-heading">{cleanSceneHeading(scene.heading) || "장소 미정"}</span>
                </button>
              );
            })}

            <div
              className="beat-lanes"
              ref={lanesRef}
              aria-label="비트 구간"
              onClick={(e) => {
                if (e.target === e.currentTarget) setSelectedId(null);
              }}
            >
              {bars.items.map(({ id, start, end, beat, ghost }) => {
                const phase = phaseOfBeat.get(id)!;
                // 다른 막에 놓였거나, 막을 정하지 않은 씬(막 미지정)에 놓였으면 ⚠
                const noAct = scenePhase[start] === null;
                const offAct = noAct || scenePhase[start] !== phase;
                const offActNote = noAct
                  ? " — 막을 정하지 않은 씬에 놓였어요. 원고에서 #으로 막을 정해 주세요"
                  : ` — ${PHASE_LABEL[phase]} 비트인데 다른 막에 놓였어요`;
                const range = ranges.get(id) ?? [start, start];
                const cls = `beat-bar phase-${phase}${ghost ? " ghost" : ""}${!ghost && selectedId === id ? " selected" : ""}${!ghost && drag?.press.beatId === id ? " dragging" : ""}`;
                const grip = (edge: "start" | "end") => (
                  <span
                    data-no-longpress
                    className={`beat-bar-grip ${edge}`}
                    title="끌어서 구간 늘리기·줄이기"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      startPress(e, {
                        kind: "resize",
                        beatId: id,
                        edge,
                        range,
                        x: e.clientX,
                        y: e.clientY,
                      });
                    }}
                  />
                );
                // 한 비트 = 반듯한 네모 하나. 안쪽 막대는 바깥 막대의 왼쪽 반이나 오른쪽 반(같은 쪽이 겹치면 그 반을 다시 나눔)
                const place = bars.layout.get(id) ?? { kind: "outer" as const, title: "full" as const };
                const nested = place.kind === "inner";
                let top = sceneTop[start] + 3;
                let bottom = sceneTop[end] + ROW_H - 3;
                let left = "2px";
                let width = "calc(100% - 4px)";
                // 칸 하나의 폭 (길이가 같은 막대끼리 나란히 나눌 때)
                const colW = (lanes: number) => `((100% - ${4 + (lanes - 1) * 4}px) / ${lanes})`;
                if (place.kind === "inner" && place.column) {
                  // 나란히 나눈 칸 안: 그 칸의 오른쪽 반 (같은 쪽이 겹치면 다시 나눔)
                  const col = colW(place.column.lanes);
                  const colLeft = `(2px + (${col} + 4px) * ${place.column.lane})`;
                  const half = `(${col} / 2 - ${NEST_INSET + 3}px)`;
                  left = `calc(${colLeft} + ${col} / 2 + 3px + ${half} * ${place.lane / place.lanes})`;
                  width = `calc(${half} / ${place.lanes} - ${place.lanes > 1 ? 2 : 0}px)`;
                  if (bottom - top - NEST_GAP_Y * 2 >= 16) {
                    top += NEST_GAP_Y;
                    bottom -= NEST_GAP_Y;
                  }
                } else if (place.kind === "inner") {
                  const half = `(50% - ${NEST_INSET + 3}px)`;
                  const base = place.side === "left" ? `${NEST_INSET}px` : "50% + 3px";
                  left = `calc(${base} + ${half} * ${place.lane / place.lanes})`;
                  width = `calc(${half} / ${place.lanes} - ${place.lanes > 1 ? 2 : 0}px)`;
                  if (place.belowTitle) top += BAR_TITLE_H;
                  // 바깥 막대와 위아래로도 살짝 띄운다 (너무 낮아지면 띄우지 않음)
                  if (bottom - top - NEST_GAP_Y * 2 >= 16) {
                    top += NEST_GAP_Y;
                    bottom -= NEST_GAP_Y;
                  }
                } else if (place.kind === "split") {
                  // 길이가 같은 막대끼리: 칸을 좌우로 나란히 나눈다
                  const col = colW(place.lanes);
                  left = `calc(2px + (${col} + 4px) * ${place.lane})`;
                  width = `calc(${col})`;
                }
                const titleCls =
                  place.kind === "outer" && place.title !== "full"
                    ? ` title-${place.title}`
                    : place.kind === "split" && place.title === "left"
                      ? " title-left"
                      : "";
                return (
                  <div
                    key={`${id}${ghost ? "-ghost" : ""}`}
                    data-no-longpress
                    className={`${cls}${nested ? " nested" : ""}${titleCls}`}
                    style={{
                      top,
                      height: bottom - top,
                      left,
                      width,
                      zIndex: nested ? 2 : 1,
                    }}
                    title={`${beat.title}${offAct ? offActNote : ""}`}
                    onPointerDown={(e) =>
                      startPress(e, {
                        kind: "move",
                        beatId: id,
                        range,
                        grab: sceneAtY(e.clientY) ?? range[0],
                        x: e.clientX,
                        y: e.clientY,
                      })
                    }
                  >
                    {!ghost && (
                      <>
                        <span className="beat-bar-title">
                          {offAct && <span className="beat-bar-warn">⚠ </span>}
                          {beat.title}
                        </span>
                        <button
                          type="button"
                          className="beat-bar-remove"
                          aria-label={`${beat.title} 빼기`}
                          title="빼기 (막 머리줄로 돌아갑니다)"
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={() => {
                            updateBoard((prev) => unplaceBeat(prev, id));
                            if (selectedId === id) setSelectedId(null);
                          }}
                        >
                          ×
                        </button>
                        {grip("start")}
                      </>
                    )}
                    {!ghost && grip("end")}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <aside className="beat-detail" aria-label="비트 메모">
          {IS_IPHONE && (selected || selectedPhase) && (
            <button
              type="button"
              className="beat-detail-close"
              aria-label="닫기"
              onClick={() => {
                setSelectedId(null);
                setSelectedPhase(null);
              }}
            >
              ×
            </button>
          )}
          {selected && IS_TOUCH_DEVICE && (
            <BeatPlaceControls
              range={ranges.get(selected.id) ?? null}
              scenes={validScenes}
              side={selected.side ?? "right"}
              onEdit={(edit) => editRange(selected.id, edit)}
              onSide={(side) => setSide(selected.id, side)}
              onRemove={() => updateBoard((prev) => unplaceBeat(prev, selected.id))}
              onPick={() => {
                setPicked(selected.id);
                setSelectedId(null);
              }}
            />
          )}
          {selected ? (
            <BeatDetail
              beat={selected}
              phase={phaseOfBeat.get(selected.id)!}
              titleRef={titleRef}
              onChange={(patch) => updateBeat(selected.id, patch)}
            />
          ) : selectedPhase ? (
            <PhaseDetail
              phase={selectedPhase}
              beats={board.beats.filter((b) => phaseOfBeat.get(b.id) === selectedPhase)}
              onPick={(id) => setSelectedId(id)}
            />
          ) : (
            <div className="beat-detail-help">
              <h3>비트 놓기</h3>
              <ol>
                <li>스크립트에서 맨 앞줄에 #과 띄어쓰기를 누르면 막을 설정할 수 있습니다.</li>
                <li>
                  {IS_TOUCH_DEVICE
                    ? "그 다음 비트를 눌러 고르고 씬을 누르세요. 꾹 눌러 끌거나, 씬을 꾹 눌러 비트를 골라도 됩니다."
                    : "그 다음 비트를 끌어 해당하는 씬에 올려 놓으세요. 씬을 우클릭해서 비트를 골라도 됩니다."}
                </li>
              </ol>
            </div>
          )}
        </aside>
      </div>

      {picked && (
        <div className="beat-pick-banner" role="status">
          <span>
            <strong>{board.beats.find((b) => b.id === picked)?.title}</strong>
            <span>
              <span className="beat-pick-dash"> — </span>놓을 씬을 누르세요
            </span>
          </span>
          <button type="button" onClick={() => setPicked(null)}>
            취소
          </button>
        </div>
      )}
      {notice && !picked && (
        <div className="beat-pick-banner notice" role="status">
          {notice}
        </div>
      )}
      {sceneMenu &&
        (() => {
          const phase = scenePhase[sceneMenu.index] ?? null;
          const unplacedBeats = board.beats.filter(
            (b) => !ranges.has(b.id) && (phase === null || phaseOfBeat.get(b.id) === phase),
          );
          const scene = validScenes[sceneMenu.index];
          return (
            <div
              className="tree-menu beat-scene-menu"
              role="menu"
              style={{
                left: Math.min(sceneMenu.x, window.innerWidth - 250),
                top: Math.min(sceneMenu.y, window.innerHeight - 60 - Math.min(unplacedBeats.length + 2, 12) * 34),
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="beat-scene-menu-label">
                {scene ? `${scene.number}. ${cleanSceneHeading(scene.heading) || "장소 미정"}` : ""}에 비트 놓기
              </div>
              {unplacedBeats.length === 0 && (
                <div className="beat-scene-menu-empty">{phase ? "이 막의 비트는 모두 놓았어요" : "남은 비트가 없어요"}</div>
              )}
              <div className="beat-scene-menu-list">
                {unplacedBeats.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setSceneMenu(null);
                      placeAt(b.id, sceneMenu.index);
                    }}
                  >
                    <span className={`beat-scene-menu-dot phase-${phaseOfBeat.get(b.id)}`} aria-hidden="true" />
                    {b.title}
                  </button>
                ))}
              </div>
              <hr />
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setSceneMenu(null);
                  if (scene) onSelectScene(scene.line);
                }}
              >
                해당 씬으로 이동
              </button>
            </div>
          );
        })()}

      {drag && dragBeat && (drag.press.kind === "place" || drag.blocked) && (
        <div
          className={`beat-chip beat-drag-ghost phase-${phaseOfBeat.get(dragBeat.id)}${drag.blocked ? " blocked" : ""}`}
          style={{ left: drag.x + 10, top: drag.y + 6 }}
        >
          {drag.blocked ? "여기에는 놓을 수 없어요 (칸은 반쪽까지만 나눠요)" : `⠿ ${dragBeat.title}`}
        </div>
      )}
    </main>
  );
}

function BeatDetail({
  beat,
  phase,
  titleRef,
  onChange,
}: {
  beat: BeatCardState;
  phase: StoryPhase;
  titleRef: React.RefObject<HTMLInputElement | null>;
  onChange: (patch: Partial<BeatCardState>) => void;
}) {
  const renamed = beat.title !== beat.defaultTitle && beat.defaultTitle.trim() !== "";
  const examples = BEAT_EXAMPLES[beat.id];
  return (
    <div className={`beat-detail-body phase-${phase}`}>
      <div className="beat-detail-head">
        <span className={`beat-phase-badge phase-${phase}`}>{PHASE_LABEL[phase]}</span>
      </div>
      <div className="beat-detail-title-row">
        <input
          ref={titleRef}
          type="text"
          className="beat-title-input"
          value={beat.title}
          placeholder={beat.defaultTitle || "비트 이름"}
          aria-label="비트 이름"
          onChange={(e) => onChange({ title: e.target.value })}
          onBlur={(e) => {
            if (!e.currentTarget.value.trim()) onChange({ title: beat.defaultTitle || "새 비트" });
          }}
        />
        {renamed && (
          <button
            type="button"
            className="beat-title-reset"
            title={`기본 이름("${beat.defaultTitle}")으로 되돌리기`}
            onClick={() => onChange({ title: beat.defaultTitle })}
          >
            ↺
          </button>
        )}
      </div>
      {beat.guide && <p className="beat-guide">{beat.guide}</p>}
      <div className="beat-section-label">메모</div>
      <textarea
        ref={growToFit}
        className="beat-synopsis"
        rows={2}
        value={beat.synopsis}
        placeholder="이 비트의 시놉시스나 구상을 적어 보세요."
        onChange={(e) => {
          growToFit(e.currentTarget);
          onChange({ synopsis: e.target.value });
        }}
      />
      {examples && (
        <div className="beat-examples">
          <div className="beat-section-label">예시 영화의 경우</div>
          {EXAMPLE_FILMS.map((film, i) => (
            <div key={film.title} className="beat-example">
              <div className="beat-example-film">
                &lt;{film.title}&gt;({film.year}) {film.director}
              </div>
              <p>{examples[i]}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** 위 색 막대에서 막 구간을 눌렀을 때: 막 설명과 이 구간의 비트 */
function PhaseDetail({
  phase,
  beats,
  onPick,
}: {
  phase: StoryPhase;
  beats: BeatCardState[];
  onPick: (id: string) => void;
}) {
  const guide = PHASE_GUIDES[phase];
  return (
    <div className={`beat-detail-body phase-${phase}`}>
      {/* 막은 비트보다 큰 단위라 제목을 색 바탕 한 줄로 다르게 보여 준다 */}
      <div className={`phase-detail-heading phase-${phase}`}>
        {PHASE_LABEL[phase]} · {guide.title}
      </div>
      <p className="beat-guide">
        {guide.range} · {guide.text}
      </p>
      {beats.length > 0 && (
        <>
          <div className="beat-section-label">이 구간의 비트</div>
          <div className="phase-detail-beats">
            {beats.map((b) => (
              <button key={b.id} type="button" className={`beat-chip phase-${phase}`} onClick={() => onPick(b.id)}>
                {b.title}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/** 아이패드·아이폰: 비트 설명 칸 위의 구간 버튼 (끌기 대신 한 씬씩) */
function BeatPlaceControls({
  range,
  scenes,
  side,
  onEdit,
  onSide,
  onRemove,
  onPick,
}: {
  range: [number, number] | null;
  scenes: SceneSummary[];
  side: "left" | "right";
  onEdit: (edit: BeatRangeEdit) => void;
  onSide: (side: "left" | "right") => void;
  onRemove: () => void;
  onPick: () => void;
}) {
  if (!range) {
    return (
      <div className="beat-place-controls">
        <button type="button" className="beat-place-pick" onClick={onPick}>
          놓을 씬 고르기
        </button>
      </div>
    );
  }
  const last = scenes.length - 1;
  const label = (i: number) => `${scenes[i]?.number ?? ""}. ${cleanSceneHeading(scenes[i]?.heading ?? "") || "장소 미정"}`;
  const can = (edit: BeatRangeEdit) => editBeatRange(range, edit, last) !== null;
  const step = (edit: BeatRangeEdit, text: string, title: string) => (
    <button type="button" className="beat-step" title={title} aria-label={title} disabled={!can(edit)} onClick={() => onEdit(edit)}>
      {text}
    </button>
  );
  return (
    <div className="beat-place-controls">
      <div className="beat-place-row">
        <span className="beat-place-name">시작</span>
        <span className="beat-place-scene">{label(range[0])}</span>
        {step("start-up", "▲", "시작을 앞 씬으로")}
        {step("start-down", "▼", "시작을 뒤 씬으로")}
      </div>
      <div className="beat-place-row">
        <span className="beat-place-name">끝</span>
        <span className="beat-place-scene">{label(range[1])}</span>
        {step("end-up", "▲", "끝을 앞 씬으로")}
        {step("end-down", "▼", "끝을 뒤 씬으로")}
      </div>
      <div className="beat-place-row">
        <span className="beat-place-name">옮기기</span>
        <span className="beat-place-scene muted">구간째 한 씬씩</span>
        {step("move-up", "▲", "구간째 앞 씬으로")}
        {step("move-down", "▼", "구간째 뒤 씬으로")}
      </div>
      <div className="beat-place-row">
        <span className="beat-place-name">자리</span>
        <span className="beat-place-seg">
          <button type="button" className={side === "left" ? "on" : ""} onClick={() => onSide("left")}>
            왼쪽
          </button>
          <button type="button" className={side === "right" ? "on" : ""} onClick={() => onSide("right")}>
            오른쪽
          </button>
        </span>
        <button type="button" className="beat-place-remove" onClick={onRemove}>
          빼기
        </button>
      </div>
    </div>
  );
}
