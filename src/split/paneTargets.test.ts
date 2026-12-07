import { describe, expect, it } from "vitest";
import {
  INITIAL_PANES,
  clampRatio,
  closePane,
  normalizePanes,
  openInFocused,
  parsePanes,
  revealScript,
  revealScriptBeside,
  scriptPane,
  secondForSplit,
  serializePanes,
  setSplit,
  showInPane,
  swapPanes,
  toggleStatsPane,
  type PaneState,
} from "./paneTargets";

const split = (a: PaneState["panes"][0], b: PaneState["panes"][1]): PaneState => ({
  ...INITIAL_PANES,
  split: true,
  panes: [a, b],
});

describe("showInPane", () => {
  it("한 화면에 문서를 열고 그 화면에 포커스를 준다", () => {
    const s = showInPane(split({ kind: "script" }, { kind: "stats" }), 1, { kind: "doc", id: "a" });
    expect(s.panes[1]).toEqual({ kind: "doc", id: "a" });
    expect(s.focus).toBe(1);
  });

  it("다른 화면이 이미 열고 있는 것을 고르면 두 화면을 서로 바꾼다", () => {
    const s = showInPane(split({ kind: "script" }, { kind: "doc", id: "a" }), 0, { kind: "doc", id: "a" });
    expect(s.panes).toEqual([{ kind: "doc", id: "a" }, { kind: "script" }]);
  });

  it("원고를 두 화면에 동시에 열 수 없다", () => {
    const s = showInPane(split({ kind: "script" }, { kind: "stats" }), 1, { kind: "script" });
    expect(s.panes).toEqual([{ kind: "stats" }, { kind: "script" }]);
  });
});

describe("setSplit / closePane / swapPanes", () => {
  it("나누기를 켜면 원고 곁에 통계가 열린다", () => {
    const s = setSplit(INITIAL_PANES, true);
    expect(s.split).toBe(true);
    expect(s.panes).toEqual([{ kind: "script" }, { kind: "stats" }]);
    expect(s.focus).toBe(0);
  });

  it("원고가 아닌 문서를 보다가 나누면 화면 2에 원고가 열린다", () => {
    const s = setSplit({ ...INITIAL_PANES, panes: [{ kind: "doc", id: "m" }, { kind: "stats" }] }, true);
    expect(s.panes[1]).toEqual({ kind: "script" });
  });

  it("나누기를 끄면 포커스가 있던 화면의 내용이 남는다", () => {
    const s = setSplit({ ...split({ kind: "script" }, { kind: "doc", id: "s" }), focus: 1 }, false);
    expect(s.split).toBe(false);
    expect(s.panes[0]).toEqual({ kind: "doc", id: "s" });
    expect(s.focus).toBe(0);
  });

  it("왼쪽 화면을 닫으면 오른쪽 내용이 화면 1이 된다", () => {
    const s = closePane(split({ kind: "script" }, { kind: "doc", id: "s" }), 0);
    expect(s.split).toBe(false);
    expect(s.panes[0]).toEqual({ kind: "doc", id: "s" });
  });

  it("두 화면을 서로 바꾼다", () => {
    const s = swapPanes(split({ kind: "script" }, { kind: "stats" }));
    expect(s.panes).toEqual([{ kind: "stats" }, { kind: "script" }]);
  });
});

describe("openInFocused (사이드바·툴바: 선택된 화면에 연다)", () => {
  const board = { kind: "doc", id: "board" } as const;
  const script = { kind: "script" } as const;
  const stats = { kind: "stats" } as const;

  it("다른 화면에 이미 있으면 서로 바꾸고 선택은 그대로 둔다", () => {
    // 화면1(선택) 3막 구조 | 화면2 스크립트 → 스크립트를 누르면 화면1(선택) 스크립트 | 화면2 3막 구조
    const s = openInFocused({ ...split(board, script), focus: 0 }, script);
    expect(s.panes).toEqual([script, board]);
    expect(s.focus).toBe(0);
  });

  it("선택된 화면에 연다: 화면2(선택)가 원고일 때 3막 구조를 누르면 화면2가 3막 구조", () => {
    const s = openInFocused({ ...split(stats, script), focus: 1 }, board);
    expect(s.panes).toEqual([stats, board]);
    expect(s.focus).toBe(1);
  });

  it("나누지 않았으면 지금 화면을 바꾼다", () => {
    const s = openInFocused(INITIAL_PANES, board);
    expect(s.split).toBe(false);
    expect(s.panes[0]).toEqual(board);
  });
});

describe("toggleStatsPane (통계 버튼)", () => {
  const board = { kind: "doc", id: "board" } as const;
  const script = { kind: "script" } as const;
  const stats = { kind: "stats" } as const;

  it("나누지 않았으면 어떤 화면이든 나눠서 화면2에 통계", () => {
    expect(toggleStatsPane(INITIAL_PANES)).toMatchObject({ split: true, panes: [script, stats], focus: 1 });
    expect(toggleStatsPane({ ...INITIAL_PANES, panes: [board, script] })).toMatchObject({ split: true, panes: [board, stats] });
  });

  it("나눴으면 선택된 화면에 통계를 연다 (다른 화면에 있으면 서로 바꿈)", () => {
    expect(toggleStatsPane({ ...split(board, script), focus: 1 }).panes).toEqual([board, stats]);
    expect(toggleStatsPane({ ...split(stats, script), focus: 1 })).toMatchObject({ panes: [script, stats], focus: 1 });
  });

  it("선택된 화면이 통계면 그 화면을 닫는다", () => {
    const s = toggleStatsPane({ ...split(script, stats), focus: 1 });
    expect(s.split).toBe(false);
    expect(s.panes[0]).toEqual(script);
  });
});

describe("setSplit 기본값", () => {
  it("3막 구조를 보던 중에 나누면 화면2는 원고", () => {
    const s = setSplit({ ...INITIAL_PANES, panes: [{ kind: "doc", id: "board" }, { kind: "stats" }] }, true);
    expect(s.panes).toEqual([{ kind: "doc", id: "board" }, { kind: "script" }]);
  });
});

describe("revealScript (구조 보드에서 씬을 눌렀을 때)", () => {
  const board = { kind: "doc", id: "board" } as const;

  it("원고가 이미 보이면 그 화면에 포커스를 준다", () => {
    const s = revealScript({ ...split({ kind: "script" }, board), focus: 1 });
    expect(s.panes).toEqual([{ kind: "script" }, board]);
    expect(s.focus).toBe(0);
  });

  it("나누지 않은 상태에서 구조 보드만 보이면 그 화면에 원고를 연다", () => {
    const s = revealScript({ ...INITIAL_PANES, panes: [board, { kind: "stats" }] });
    expect(s.panes[0]).toEqual({ kind: "script" });
  });

  it("두 화면 모두 원고가 아니면 포커스가 없는 쪽에 원고를 연다", () => {
    const s = revealScript({ ...split(board, { kind: "stats" }), focus: 0 });
    expect(s.panes).toEqual([board, { kind: "script" }]);
    expect(scriptPane(s)).toBe(1);
  });

  it("3막 구조 보드는 덮어쓰지 않고 통계 화면에 원고를 연다", () => {
    const isBoard = (t: { kind: string }) => t.kind === "doc";
    const s = revealScript({ ...split({ kind: "stats" }, board), focus: 0 }, isBoard);
    expect(s.panes).toEqual([{ kind: "script" }, board]);
  });
});

describe("revealScriptBeside (통계에서 씬을 눌렀을 때)", () => {
  const board = { kind: "doc", id: "board" } as const;

  it("통계는 그대로 두고 다른 화면(3막 구조 등)에 원고를 연다", () => {
    const s = revealScriptBeside({ ...split(board, { kind: "stats" }), focus: 0 }, 1);
    expect(s.panes).toEqual([{ kind: "script" }, { kind: "stats" }]);
    expect(s.focus).toBe(0);
  });

  it("원고가 이미 보이면 그 화면으로만 간다", () => {
    const s = revealScriptBeside({ ...split({ kind: "script" }, { kind: "stats" }), focus: 1 }, 1);
    expect(s.panes).toEqual([{ kind: "script" }, { kind: "stats" }]);
    expect(s.focus).toBe(0);
  });

  it("나누지 않고 통계만 보고 있었으면 화면을 나눠 옆에 원고를 연다", () => {
    const s = revealScriptBeside({ ...INITIAL_PANES, panes: [{ kind: "stats" }, board] }, 0);
    expect(s.split).toBe(true);
    expect(s.panes).toEqual([{ kind: "stats" }, { kind: "script" }]);
  });
});

describe("normalizePanes", () => {
  const valid = { docIds: new Set(["a", "b"]), revisionIds: new Set(["r1"]), mainScriptId: "main" };

  it("사라진 문서나 수정고는 원고로 바꾼다", () => {
    const s = normalizePanes(split({ kind: "doc", id: "gone" }, { kind: "revision", id: "gone" }), valid);
    expect(s.panes[0]).toEqual({ kind: "script" });
    // 둘 다 원고가 되면 화면 2는 통계로 바뀐다
    expect(s.panes[1]).toEqual({ kind: "stats" });
  });

  it("원고 문서 id는 원고 화면으로 정리한다", () => {
    const s = normalizePanes(split({ kind: "doc", id: "main" }, { kind: "doc", id: "a" }), valid);
    expect(s.panes).toEqual([{ kind: "script" }, { kind: "doc", id: "a" }]);
  });

  it("문제가 없으면 같은 객체를 돌려준다", () => {
    const s = split({ kind: "script" }, { kind: "doc", id: "a" });
    expect(normalizePanes(s, valid)).toBe(s);
  });
  it("휴지통 항목은 휴지통에 있을 때만 보이고, 되살리거나 비우면 원고로 돌아간다", () => {
    const s = split({ kind: "script" }, { kind: "trash", id: "t1" });
    expect(normalizePanes(s, { ...valid, trashIds: new Set(["t1"]) })).toBe(s);
    expect(normalizePanes(s, { ...valid, trashIds: new Set() }).panes[1]).toEqual({ kind: "stats" });
  });
});

describe("저장과 불러오기", () => {
  it("저장한 값을 그대로 불러온다", () => {
    const s: PaneState = { split: true, panes: [{ kind: "script" }, { kind: "doc", id: "x" }], focus: 1, ratio: 0.4 };
    expect(parsePanes(serializePanes(s))).toEqual(s);
  });

  it("망가진 값은 처음 상태로 돌아간다", () => {
    expect(parsePanes("{nope")).toEqual(INITIAL_PANES);
    expect(parsePanes(null)).toEqual(INITIAL_PANES);
    expect(parsePanes('{"panes":[{"kind":"zzz"}]}').panes).toEqual(INITIAL_PANES.panes);
  });

  it("너비 비율은 범위 안으로 맞춘다", () => {
    expect(clampRatio(0.05)).toBe(0.25);
    expect(clampRatio(0.99)).toBe(0.75);
    expect(clampRatio(NaN)).toBe(0.5);
  });
});

describe("다시 나누면 마지막으로 나눠 보던 화면", () => {
  const doc = { kind: "doc" as const, id: "note" };
  const board = { kind: "doc" as const, id: "board" };
  const all = () => true;

  it("문서 화면을 닫고 다시 나누면 그 문서가 화면 2에 열린다 (3막 구조가 아니라)", () => {
    const closed = closePane(split({ kind: "script" }, doc), 1);
    expect(closed.lastSecond).toEqual(doc);
    const second = secondForSplit(closed, all, board);
    expect(second).toEqual(doc);
    expect(setSplit(closed, true, second).panes).toEqual([{ kind: "script" }, doc]);
  });

  it("화면 나누기 버튼으로 끌 때도 선택되지 않은 쪽을 기억한다", () => {
    const off = setSplit({ ...split({ kind: "script" }, doc), focus: 1 }, false);
    expect(off.panes[0]).toEqual(doc);
    expect(off.lastSecond).toEqual({ kind: "script" });
  });

  it("처음이거나, 기억한 문서가 사라졌거나, 화면 1과 같으면 대신 열 것을 쓴다", () => {
    expect(secondForSplit(INITIAL_PANES, all, board)).toEqual(board);
    const closed = closePane(split({ kind: "script" }, doc), 1);
    expect(secondForSplit(closed, () => false, board)).toEqual(board);
    expect(secondForSplit({ ...closed, panes: [doc, doc] }, all, board)).toEqual(board);
    expect(secondForSplit(INITIAL_PANES, all)).toEqual({ kind: "stats" });
  });

  it("저장했다가 읽어도 기억한다", () => {
    const closed = closePane(split({ kind: "script" }, doc), 1);
    expect(parsePanes(serializePanes(closed)).lastSecond).toEqual(doc);
    expect(parsePanes(serializePanes(INITIAL_PANES)).lastSecond).toBeUndefined();
  });
});
