/**
 * 나만의 명대사 입력 다듬기. 설정 창도 쓰므로 명대사 목록(quotes.ts)과 따로 둔다
 * (아이폰·아이패드판에는 명대사 목록을 넣지 않는다).
 */

/** 나만의 명대사는 최대 두 줄, 한 줄에 100자까지 */
export const MAX_CUSTOM_LINES = 2;
export const MAX_CUSTOM_CHARS = 100;

/** 입력창에 적은 글을 나만의 명대사 줄들로 바꾼다 (빈 줄은 뺀다) */
export function customQuoteLines(text: string): string[] {
  return text
    .split("\n")
    .map((l) => l.trim().slice(0, MAX_CUSTOM_CHARS))
    .filter(Boolean)
    .slice(0, MAX_CUSTOM_LINES);
}

/** 입력창 글을 두 줄, 줄마다 100자까지로 맞춘다 (적는 도중이라 빈 줄은 그대로 둔다) */
export function limitCustomQuotes(text: string): string {
  return text
    .split("\n")
    .slice(0, MAX_CUSTOM_LINES)
    .map((l) => l.slice(0, MAX_CUSTOM_CHARS))
    .join("\n");
}
