/**
 * 일반 문서(마크다운) 푸터 왼쪽 도움말: 커서가 있는 줄이 어떤 모양인지와, 그 줄에서 쓸 수 있는 기호·키.
 * 원고 화면의 "액션  ⏎ 액션  Tab 인물"처럼 짧게: 항목은 셋까지, 항목마다 두세 단어.
 */
export type HintPart = { key?: string; text: string };
export type LineHint = { label: string; parts: HintPart[] };

const LIST_PARTS: HintPart[] = [
  { key: "⏎", text: "다음 항목" },
  { key: "⏎⏎", text: "목록 끝" },
];

export function markdownLineHint(line: string): LineHint {
  const heading = /^(#{1,6})\s/.exec(line);
  if (heading) {
    const level = heading[1].length;
    return {
      label: level === 1 ? "큰 제목" : level === 2 ? "중간 제목" : "작은 제목",
      parts: [{ key: "#", text: "개수로 크기" }],
    };
  }
  if (/^\s*[-*+]\s\[[ xX]\]\s/.test(line)) return { label: "할 일", parts: [{ key: "[x]", text: "끝낸 일" }, ...LIST_PARTS] };
  if (/^\s*[-*+]\s/.test(line)) return { label: "목록", parts: LIST_PARTS };
  if (/^\s*\d+[.)]\s/.test(line)) return { label: "번호 목록", parts: LIST_PARTS };
  if (/^\s*>/.test(line)) return { label: "인용", parts: [{ key: "⏎", text: "이어 쓰기" }, { key: "⏎⏎", text: "인용 끝" }] };
  if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) return { label: "구분선", parts: [{ text: "위아래 나누기" }] };
  if (/^\s*```/.test(line)) return { label: "코드", parts: [{ key: "```", text: "닫기" }] };
  return {
    label: "본문",
    parts: [
      { key: "#", text: "제목" },
      { key: "-", text: "목록" },
      { key: ">", text: "인용" },
    ],
  };
}
