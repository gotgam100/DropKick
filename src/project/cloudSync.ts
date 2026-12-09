/**
 * 맥 ↔ 아이패드·아이폰 이어 쓰기에서 덮어쓰기를 막는 규칙 (순수 함수).
 *
 * 프로젝트를 열거나 저장할 때 project.json을 고친 시각(stamp)을 적어 둔다. project.json은 저장할 때 맨 마지막에 쓰므로,
 * 이 시각이 달라졌으면 그 뒤에 다른 기기(또는 iCloud)가 프로젝트를 바꾼 것이다.
 */

/** 적어 둔 시각과 지금 파일 시각이 다르면 다른 기기에서 바뀐 것. (적어 둔 게 없거나 파일이 없으면 아님) */
export function changedElsewhere(known: number | null, disk: number): boolean {
  return known !== null && known !== 0 && disk !== 0 && disk !== known;
}

/**
 * 앱으로 돌아왔을 때(또는 저장하기 전에) 할 일.
 * - nothing: 바뀐 게 없음
 * - reload: 다른 기기에서 바뀌었고 이 기기에서 고친 게 없음 → 조용히 다시 불러오기
 * - ask: 양쪽 다 바뀜 → 어느 쪽을 남길지 묻기
 */
export function syncAction(changed: boolean, dirty: boolean): "nothing" | "reload" | "ask" {
  if (!changed) return "nothing";
  return dirty ? "ask" : "reload";
}

/** 프로젝트 이름으로 못 쓰는 글자(/ :)를 바꾸고 앞뒤 빈칸·점을 뗀다. 비면 "제목 없음" */
export function cleanProjectName(name: string): string {
  const cleaned = name.replace(/[/:\\]/g, "-").replace(/^[\s.]+|\s+$/g, "");
  return cleaned || "제목 없음";
}

/** 같은 이름이 있으면 뒤에 2, 3…을 붙인다 */
export function uniqueProjectName(existing: readonly string[], base: string): string {
  const taken = new Set(existing);
  if (!taken.has(base)) return base;
  for (let n = 2; n < 1000; n++) {
    const candidate = `${base} ${n}`;
    if (!taken.has(candidate)) return candidate;
  }
  return `${base} ${Date.now()}`;
}
