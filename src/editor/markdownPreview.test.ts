import { describe, expect, it } from "vitest";
import { EditorState } from "@codemirror/state";
import { markdown } from "@codemirror/lang-markdown";
import { ensureSyntaxTree } from "@codemirror/language";
import { previewMarks } from "./markdownPreview";

/** 글에서 기호를 숨긴 뒤 남는 글과, 점·구분선·인용 표시를 보기 쉽게 돌려준다 */
function preview(text: string) {
  const state = EditorState.create({ doc: text, extensions: [markdown()] });
  ensureSyntaxTree(state, state.doc.length, 5000);
  let out = "";
  let pos = 0;
  for (const m of previewMarks(state)) {
    if (m.from < pos) continue;
    out += text.slice(pos, m.from);
    if (m.kind === "bullet") out += "•";
    if (m.kind === "hr") out += "[선]";
    if (m.kind === "quote") out += "[인용]";
    pos = Math.max(pos, m.to);
  }
  return out + text.slice(pos);
}

describe("마크다운 기호 숨기기", () => {
  it("제목 기호와 뒤 띄어쓰기를 숨긴다", () => {
    expect(preview("# 인물 설정\n## 성격")).toBe("인물 설정\n성격");
  });

  it("굵게·기울임·코드 기호를 숨긴다", () => {
    expect(preview("**굵게** *기울임* `코드`")).toBe("굵게 기울임 코드");
  });

  it("짝 없는 별표는 그대로 둔다", () => {
    expect(preview("별점 *** 세 개")).toBe("별점 *** 세 개");
  });

  it("점 목록은 점으로, 번호 목록은 번호 그대로", () => {
    expect(preview("- 하나\n- 둘")).toBe("• 하나\n• 둘");
    expect(preview("1. 하나\n2. 둘")).toBe("1. 하나\n2. 둘");
  });

  it("인용 기호를 숨기고 인용 줄로 표시한다", () => {
    expect(preview("> 대사 메모")).toBe("[인용]대사 메모");
  });

  it("링크는 글만 남긴다", () => {
    expect(preview("[참고](https://fountain.io)")).toBe("참고");
  });

  it("구분선은 선으로", () => {
    expect(preview("위\n\n---\n\n아래")).toBe("위\n\n[선]\n\n아래");
  });

  it("\\* 는 별표 글자만 남긴다", () => {
    expect(preview("\\*별\\*")).toBe("*별*");
  });
});
