import { describe, expect, it } from "vitest";
import type { SceneSummary } from "../analysis/analyze";
import { planFiles } from "../project/tree";
import {
  editBeatRange,
  fitChipCount,
  SAVE_THE_CAT_BEATS,
  beatRangeIndex,
  layoutBeats,
  setBeatSide,
  claimBeatSide,
  beatLayoutAllowed,
  placeBeat,
  unplaceBeat,
  createCustomBeatCard,
  createDefaultStructureBoard,
  makeSceneRef,
  parseStructureBoard,
  resolveSceneRef,
  serializeStructureBoard,
} from "./structureModel";

function mockScene(
  number: number,
  heading: string,
  text: string,
  page = 1,
  eighths = 4,
): SceneSummary {
  return {
    line: number * 5,
    number,
    heading: `S#${number}. ${heading}`,
    eighths,
    page,
    characters: [],
    speeches: 0,
    synopsis: [],
    text,
  };
}

describe("3막 구조 보드 (Save the Cat 15단계)", () => {
  it("세이브 더 캣 15단계 기본 카드가 1막(5)·2막(7)·3막(3)으로 생성되며 구성점 명칭이 반영된다", () => {
    const board = createDefaultStructureBoard();
    expect(board.beats).toHaveLength(15);
    expect(SAVE_THE_CAT_BEATS.filter((b) => b.act === 1)).toHaveLength(5);
    expect(SAVE_THE_CAT_BEATS.filter((b) => b.act === 2)).toHaveLength(7);
    expect(SAVE_THE_CAT_BEATS.filter((b) => b.act === 3)).toHaveLength(3);
    expect(board.beats[0].title).toBe("오프닝 이미지");
    expect(board.beats[4].title).toBe("토론(구성점1)");
    expect(board.beats[8].title).toBe("중간점");
    expect(board.beats[9].title).toBe("악당이 다가오다");
    expect(board.beats[11].title).toBe("영혼의 어두운 밤(구성점2)");
    expect(board.beats[14].title).toBe("마지막 이미지");
  });

  it("카드 명칭 커스텀 수정, 여러 줄 시놉시스, 복수 씬 등록, 카드 추가·삭제를 저장하고 복원한다", () => {
    const board = createDefaultStructureBoard();
    const s1 = mockScene(1, "내부. 복싱 체육관 - 밤", "민재가 홀로 샌드백을 친다.");
    const s2 = mockScene(2, "외부. 골목길 - 밤", "민재가 빗속을 걸어간다.");

    board.beats[0].title = "프롤로그 (커스텀 제목)";
    board.beats[0].synopsis = "첫째 줄\n둘째 줄\n셋째 줄\n넷째 줄 (스크롤 확인용)";
    board.beats[0].scenes = [makeSceneRef(s1), makeSceneRef(s2)];

    // 1막에서 카드 1개 삭제하고, 2막에 커스텀 카드 1개 추가
    board.beats.splice(1, 1);
    const customCard = createCustomBeatCard(2, "서브플롯 위기");
    board.beats.push(customCard);

    const raw = serializeStructureBoard(board);
    const loaded = parseStructureBoard(raw);

    expect(loaded.beats).toHaveLength(15);
    expect(loaded.beats[0].title).toBe("프롤로그 (커스텀 제목)");
    expect(loaded.beats[0].synopsis.split("\n")).toHaveLength(4);
    expect(loaded.beats[0].scenes).toHaveLength(2);
    expect(loaded.beats.some((b) => b.title === "서브플롯 위기" && b.act === 2)).toBe(true);
  });

  it("앞에 새 씬이 추가되어 씬 번호가 밀려도 등록된 씬을 정확히 추적한다", () => {
    const originalScene = mockScene(3, "내부. 병원 복도 - 낮", "의사가 차트를 들고 나온다.");
    const ref = makeSceneRef(originalScene);

    // 앞에 씬 2개가 추가되어 S#3이 S#5로 밀린 상황
    const updatedScenes = [
      mockScene(1, "외부. 서울역 - 아침", "기차가 도착한다."),
      mockScene(2, "내부. 택시 안 - 아침", "민재가 창밖을 본다."),
      mockScene(5, "내부. 병원 복도 - 낮", "의사가 차트를 들고 나온다."),
    ];

    const resolved = resolveSceneRef(ref, updatedScenes);
    expect(resolved).not.toBeNull();
    expect(resolved?.number).toBe(5);
  });

  it(".beats 파일 확장자 매핑이 올바르게 동작한다", () => {
    const tree = planFiles([
      { id: "d1", type: "structure", name: "3막 구조", file: "" },
    ]);
    expect(tree[0].type === "structure" && tree[0].file).toBe("3막 구조.beats");
  });
});

describe("비트 구간 (씬 목록 위에 걸치는 비트)", () => {
  const scenes = [1, 2, 3, 4, 5].map((n) => mockScene(n, `실내. 장소${n} - 낮`, `본문 ${n}`));

  it("놓은 비트는 시작~끝 씬 순서 번호를 돌려주고, 저장했다 다시 읽어도 같다", () => {
    let board = createDefaultStructureBoard();
    board = placeBeat(board, "set-up", scenes[3], scenes[1]);
    const again = parseStructureBoard(serializeStructureBoard(board));
    const beat = again.beats.find((b) => b.id === "set-up")!;
    expect(beatRangeIndex(beat, scenes)).toEqual([1, 3]);
  });

  it("앞에 씬이 끼어들어도 구간이 그 씬을 따라간다", () => {
    const board = placeBeat(createDefaultStructureBoard(), "catalyst", scenes[2], scenes[2]);
    const shifted = [mockScene(1, "실외. 새 장소 - 밤", "새 본문"), ...scenes.map((s) => mockScene(s.number + 1, s.heading.replace(/^S#\d+\. /, ""), s.text))];
    const beat = board.beats.find((b) => b.id === "catalyst")!;
    expect(beatRangeIndex(beat, shifted)).toEqual([3, 3]);
  });

  it("예전 방식으로 등록한 씬은 처음~끝을 구간으로 보고, 빼면 둘 다 지운다", () => {
    const board = createDefaultStructureBoard();
    const beat = { ...board.beats[0], scenes: [makeSceneRef(scenes[4]), makeSceneRef(scenes[2])] };
    expect(beatRangeIndex(beat, scenes)).toEqual([2, 4]);
    const removed = unplaceBeat({ ...board, beats: [beat] }, beat.id).beats[0];
    expect(removed.scenes).toEqual([]);
    expect(removed.range).toBeUndefined();
    expect(beatRangeIndex(removed, scenes)).toBeNull();
  });

  describe("겹친 비트 배치", () => {
    const place = (items: { id: string; start: number; end: number; side?: "left" | "right" }[]) => layoutBeats(items);

    it("안 겹치면 모두 바깥, 이름은 칸 전체", () => {
      const m = place([
        { id: "a", start: 0, end: 2 },
        { id: "b", start: 3, end: 3 },
      ]);
      expect(m.get("a")).toEqual({ kind: "outer", title: "full" });
      expect(m.get("b")).toEqual({ kind: "outer", title: "full" });
    });

    it("긴 막대 안 가운데에 짧은 막대: 고른 쪽 반에 얹힌다", () => {
      const m = place([
        { id: "dark", start: 0, end: 4 },
        { id: "bad", start: 2, end: 3, side: "left" },
      ]);
      expect(m.get("dark")).toEqual({ kind: "outer", title: "full" });
      expect(m.get("bad")).toMatchObject({ kind: "inner", side: "left", lanes: 1 });
    });

    it("긴 막대 맨 위에 두 칸짜리를 넣어도 바깥·안쪽이 바뀌지 않고, 바깥 이름은 빈 반쪽에", () => {
      for (const side of ["left", "right"] as const) {
        const m = place([
          { id: "dark", start: 0, end: 4 },
          { id: "bad", start: 0, end: 1, side },
        ]);
        expect(m.get("dark")).toEqual({ kind: "outer", title: side === "left" ? "right" : "left" });
        expect(m.get("bad")).toMatchObject({ kind: "inner", side, belowTitle: false });
      }
    });

    it("짧은 막대가 긴 막대보다 위에서 시작해도 긴 막대가 바깥이다", () => {
      const m = place([
        { id: "dark", start: 2, end: 6 },
        { id: "bad", start: 0, end: 3 },
      ]);
      expect(m.get("dark")?.kind).toBe("outer");
      expect(m.get("bad")?.kind).toBe("inner");
    });

    it("길이가 같으면 품지 않고 좌우로 칸을 나눈다 (구간이 어긋나도)", () => {
      const same = place([
        { id: "a", start: 0, end: 2 },
        { id: "b", start: 0, end: 2 },
      ]);
      expect(same.get("a")).toEqual({ kind: "split", lane: 0, lanes: 2, title: "full" });
      expect(same.get("b")).toEqual({ kind: "split", lane: 1, lanes: 2, title: "full" });
      const shifted = place([
        { id: "b", start: 1, end: 3 },
        { id: "a", start: 0, end: 2 },
      ]);
      expect(shifted.get("a")).toMatchObject({ kind: "split", lane: 0, lanes: 2 });
      expect(shifted.get("b")).toMatchObject({ kind: "split", lane: 1, lanes: 2 });
    });

    it("길이가 같을 때 고른 쪽을 따르고, 둘이 같은 쪽을 고르면 나중 것이 반대쪽", () => {
      const m = place([
        { id: "a", start: 0, end: 2 },
        { id: "b", start: 0, end: 2, side: "left" },
      ]);
      expect(m.get("a")).toMatchObject({ kind: "split", lane: 1, lanes: 2 });
      expect(m.get("b")).toMatchObject({ kind: "split", lane: 0, lanes: 2 });
    });

    it("가장 작은 칸은 반쪽: 좌우로 나눈 칸에 또 넣거나 한쪽 반에 둘을 겹치면 허락하지 않는다", () => {
      expect(beatLayoutAllowed([{ id: "a", start: 0, end: 4 }, { id: "b", start: 1, end: 2, side: "left" }])).toBe(true);
      expect(
        beatLayoutAllowed([
          { id: "a", start: 0, end: 4 },
          { id: "b", start: 1, end: 2, side: "left" },
          { id: "c", start: 1, end: 3, side: "right" },
        ]),
      ).toBe(true);
      expect(beatLayoutAllowed([{ id: "a", start: 0, end: 2 }, { id: "b", start: 0, end: 2 }])).toBe(true);
      // 좌우로 나눈 칸 안에 또 다른 비트
      expect(
        beatLayoutAllowed([
          { id: "a", start: 0, end: 2 },
          { id: "b", start: 0, end: 2 },
          { id: "c", start: 1, end: 1 },
        ]),
      ).toBe(false);
      // 셋을 나란히
      expect(
        beatLayoutAllowed([
          { id: "a", start: 0, end: 2 },
          { id: "b", start: 0, end: 2 },
          { id: "c", start: 0, end: 2 },
        ]),
      ).toBe(false);
      // 바깥 막대 양쪽 반이 다 찬 줄에 하나 더
      expect(
        beatLayoutAllowed([
          { id: "a", start: 0, end: 6 },
          { id: "b", start: 1, end: 3, side: "left" },
          { id: "c", start: 1, end: 3, side: "right" },
          { id: "d", start: 2, end: 2 },
        ]),
      ).toBe(false);
    });

    it("끌어 놓은 비트가 고른 쪽을 차지하고, 같은 길이 짝은 반대쪽으로 비킨다", () => {
      const board = createDefaultStructureBoard();
      const [a, b] = board.beats;
      const items = [
        { id: a.id, start: 0, end: 2 },
        { id: b.id, start: 0, end: 2 },
      ];
      const next = claimBeatSide(setBeatSide(board, a.id, "left"), items, b.id, "left");
      const withSides = items.map((it) => ({ ...it, side: next.beats.find((x) => x.id === it.id)?.side }));
      expect(layoutBeats(withSides).get(b.id)).toMatchObject({ kind: "split", lane: 0, lanes: 2 });
      expect(layoutBeats(withSides).get(a.id)).toMatchObject({ kind: "split", lane: 1, lanes: 2 });
    });

    it("나란히 나눈 막대 안에 짧은 막대가 들어가면 고른 쪽 칸의 오른쪽 반에 얹히고, 그 칸 이름은 왼쪽 반에", () => {
      const m = place([
        { id: "a", start: 0, end: 4 },
        { id: "b", start: 0, end: 4 },
        { id: "c", start: 0, end: 0, side: "left" },
      ]);
      expect(m.get("c")).toMatchObject({ kind: "inner", side: "right", column: { lane: 0, lanes: 2 } });
      expect(m.get("a")).toEqual({ kind: "split", lane: 0, lanes: 2, title: "left" });
      expect(m.get("b")).toEqual({ kind: "split", lane: 1, lanes: 2, title: "full" });
    });

    it("같은 쪽에 겹치면 비어 있는 반대쪽으로 간다", () => {
      const m = place([
        { id: "dark", start: 0, end: 6 },
        { id: "x", start: 1, end: 3, side: "right" },
        { id: "y", start: 2, end: 4, side: "right" },
      ]);
      expect(m.get("x")).toMatchObject({ side: "right", lanes: 1 });
      expect(m.get("y")).toMatchObject({ side: "left", lanes: 1 });
    });

    it("양쪽이 다 차면 고른 쪽 반을 다시 나눈다", () => {
      const m = place([
        { id: "dark", start: 0, end: 6 },
        { id: "x", start: 1, end: 4, side: "right" },
        { id: "y", start: 1, end: 3, side: "left" },
        { id: "z", start: 2, end: 2, side: "right" },
      ]);
      expect(m.get("x")).toMatchObject({ side: "right", lane: 0, lanes: 2 });
      expect(m.get("z")).toMatchObject({ side: "right", lane: 1, lanes: 2 });
      expect(m.get("y")).toMatchObject({ side: "left", lanes: 1 });
    });

    it("바깥 첫 씬 양쪽 반이 다 차면 두 줄 이상인 안쪽 막대를 이름 줄 아래로 내리고 그쪽에 이름을 쓴다", () => {
      const m = place([
        { id: "dark", start: 0, end: 5 },
        { id: "x", start: 0, end: 2, side: "left" },
        { id: "y", start: 0, end: 0, side: "right" },
      ]);
      expect(m.get("dark")).toEqual({ kind: "outer", title: "left" });
      expect(m.get("x")).toMatchObject({ belowTitle: true });
      expect(m.get("y")).toMatchObject({ belowTitle: false });
    });

    it("두 막대에 걸친 더 긴 막대는 바깥, 걸린 두 막대는 안쪽", () => {
      const m = place([
        { id: "a", start: 0, end: 3 },
        { id: "b", start: 5, end: 8 },
        { id: "c", start: 2, end: 7 },
      ]);
      expect(m.get("c")?.kind).toBe("outer");
      expect(m.get("a")?.kind).toBe("inner");
      expect(m.get("b")?.kind).toBe("inner");
    });
  });

  it("안에 얹힐 쪽(왼쪽·오른쪽)을 저장하고, 빼면 지운다", () => {
    const board = createDefaultStructureBoard();
    const id = board.beats[0].id;
    const left = setBeatSide(board, id, "left");
    expect(parseStructureBoard(serializeStructureBoard(left)).beats[0].side).toBe("left");
    expect(setBeatSide(left, id, null).beats[0].side).toBeUndefined();
    const placed = placeBeat(left, id, scenes[0], scenes[1]);
    expect(unplaceBeat(placed, id).beats[0].side).toBeUndefined();
  });



});

describe("머리줄 비트 칩 한 줄", () => {
  it("다 들어가면 전부 보인다", () => {
    expect(fitChipCount([50, 60, 40], 158, 4, 30)).toBe(3);
  });
  it("넘치면 +N 자리를 남기고 앞에서부터 들어가는 만큼", () => {
    // 30(+N) + 4 + 50 + 4 + 60 = 148 ≤ 150, 다음 40은 넘친다
    expect(fitChipCount([50, 60, 40], 150, 4, 30)).toBe(2);
  });
  it("하나도 안 들어가면 +N만", () => {
    expect(fitChipCount([120, 60], 100, 4, 30)).toBe(0);
  });
  it("칩이 없으면 0", () => {
    expect(fitChipCount([], 100, 4, 30)).toBe(0);
  });
});


describe("비트 영화 예시", () => {
  it("기본 15비트마다 영화 수만큼 예시가 있다", async () => {
    const { BEAT_EXAMPLES, EXAMPLE_FILMS } = await import("./beatExamples");
    for (const b of SAVE_THE_CAT_BEATS) {
      expect(BEAT_EXAMPLES[b.id]?.length, b.id).toBe(EXAMPLE_FILMS.length);
    }
  });
});

describe("editBeatRange (아이패드·아이폰 ▲▼ 버튼)", () => {
  it("시작·끝을 한 씬씩 늘리고 줄인다", () => {
    expect(editBeatRange([2, 4], "start-up", 9)).toEqual([1, 4]);
    expect(editBeatRange([2, 4], "start-down", 9)).toEqual([3, 4]);
    expect(editBeatRange([2, 4], "end-up", 9)).toEqual([2, 3]);
    expect(editBeatRange([2, 4], "end-down", 9)).toEqual([2, 5]);
  });

  it("구간째 한 씬씩 옮긴다", () => {
    expect(editBeatRange([2, 4], "move-up", 9)).toEqual([1, 3]);
    expect(editBeatRange([2, 4], "move-down", 9)).toEqual([3, 5]);
  });

  it("처음·끝 씬을 넘거나 시작이 끝을 넘으면 null", () => {
    expect(editBeatRange([0, 3], "start-up", 9)).toBeNull();
    expect(editBeatRange([0, 3], "move-up", 9)).toBeNull();
    expect(editBeatRange([5, 9], "end-down", 9)).toBeNull();
    expect(editBeatRange([5, 9], "move-down", 9)).toBeNull();
    expect(editBeatRange([4, 4], "start-down", 9)).toBeNull();
    expect(editBeatRange([4, 4], "end-up", 9)).toBeNull();
  });
});
