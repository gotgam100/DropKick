/**
 * 수정고 비교에서 설정 문서를 줄 단위로 비교할 수 있게 읽기 쉬운 글로 바꾼다.
 * 일반 문서(Markdown)는 그대로, 3막 구조(.beats, JSON)는 막·비트마다 한 줄씩 풀어 쓴다.
 */
import type { DocType } from "../project/model";
import { ACT_META, parseStructureBoard, type AssignedSceneRef } from "../structure/structureModel";

const sceneLabel = (ref: AssignedSceneRef) => (ref.sceneNumber > 0 ? `${ref.sceneNumber}.` : ref.heading || "씬");

/** 3막 구조 보드를 "막 제목 / · 비트 — 놓은 씬 / 메모" 줄로 */
export function structureText(text: string): string {
  let board;
  try {
    board = parseStructureBoard(text);
  } catch {
    return text;
  }
  const out: string[] = [];
  for (const act of [1, 2, 3] as const) {
    if (out.length > 0) out.push("");
    out.push(ACT_META[act].title);
    for (const beat of board.beats.filter((b) => b.act === act)) {
      let place = "";
      if (beat.range) {
        const a = sceneLabel(beat.range.start);
        const b = sceneLabel(beat.range.end);
        place = a === b ? `씬 ${a}` : `씬 ${a} ~ ${b}`;
      } else if (beat.scenes.length > 0) {
        place = `씬 ${beat.scenes.map(sceneLabel).join(", ")}`;
      }
      out.push(place ? `· ${beat.title} — ${place}` : `· ${beat.title}`);
      for (const line of beat.synopsis.split("\n")) if (line.trim()) out.push(`    ${line.trim()}`);
    }
  }
  return out.join("\n");
}

/** 비교할 글: 3막 구조는 풀어 쓴 글, 나머지는 그대로 */
export function comparableDocText(type: DocType, text: string): string {
  return type === "structure" ? structureText(text) : text;
}
