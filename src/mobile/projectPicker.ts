/**
 * 아이패드·아이폰의 프로젝트 저장·열기 창을 부르는 다리.
 * useProject(저장·열기 흐름)가 pickProject로 물으면, 화면에 붙어 있는 ProjectFilesDialog가 답한다.
 * (맥은 맥 기본 저장·열기 창을 쓴다)
 */
/** save: 이름과 저장할 곳을 고른다. title은 창 제목(프로젝트 저장 / 다른 이름으로 저장 / 새 프로젝트) */
export type PickRequest = { mode: "open" } | { mode: "save"; name: string; title: string };

type Handler = (request: PickRequest) => Promise<string | null>;
let handler: Handler | null = null;

export function setProjectPicker(next: Handler | null) {
  handler = next;
}

/** 고른 프로젝트 경로(저장이면 새로 만들 경로), 취소하면 null */
export function pickProject(request: PickRequest): Promise<string | null> {
  return handler ? handler(request) : Promise.resolve(null);
}
