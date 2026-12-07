/**
 * 업데이트 창의 "달라진 점": release-notes/<버전>.md 글(latest.json의 notes)을 제목과 항목으로 나눈다. (순수 함수)
 *
 *   DropKick 0.8.1 — 경계선 끌기 고침      → 제목 "경계선 끌기 고침" (앞의 "DropKick 버전 —"는 뗀다)
 *
 *   - 사이드바나 … 고쳤습니다               → 항목 (줄 앞 - · * 는 뗀다)
 *   그 밖의 줄                               → 항목 (앞 줄이 항목이고 들여 쓴 줄이면 그 항목에 이어 붙인다)
 */
export type ReleaseNotes = { title: string; items: string[] };

const TITLE_PREFIX = /^(?:#+\s*)?(?:DropKick|드롭킥)\s*v?\d+(?:\.\d+)*\s*[—–\-:]\s*/i;
const BULLET = /^\s*[-*•·]\s+/;

export function parseReleaseNotes(body: string | undefined | null): ReleaseNotes {
  const lines = (body ?? "").replace(/\r\n?/g, "\n").split("\n");
  let title = "";
  const items: string[] = [];
  let lastWasItem = false;
  for (const raw of lines) {
    const line = raw.trimEnd();
    if (!line.trim()) {
      lastWasItem = false;
      continue;
    }
    if (!title && !items.length && !BULLET.test(line)) {
      title = line.trim().replace(TITLE_PREFIX, "").replace(/^#+\s*/, "").trim();
      continue;
    }
    if (BULLET.test(line)) {
      items.push(line.replace(BULLET, "").trim());
      lastWasItem = true;
    } else if (lastWasItem && /^\s/.test(raw)) {
      items[items.length - 1] += ` ${line.trim()}`;
    } else {
      items.push(line.trim().replace(/^#+\s*/, ""));
      lastWasItem = true;
    }
  }
  return { title, items };
}
