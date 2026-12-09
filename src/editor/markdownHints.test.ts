import { describe, expect, it } from "vitest";
import { markdownLineHint } from "./markdownHints";

describe("문서 푸터 도움말", () => {
  it("제목은 # 개수로 크기를 가른다", () => {
    expect(markdownLineHint("# 시놉시스").label).toBe("큰 제목");
    expect(markdownLineHint("## 1막").label).toBe("중간 제목");
    expect(markdownLineHint("### 메모").label).toBe("작은 제목");
  });
  it("#만 있고 띄어쓰기가 없으면 본문", () => {
    expect(markdownLineHint("#해시태그").label).toBe("본문");
  });
  it("목록·번호 목록·할 일·인용·구분선", () => {
    expect(markdownLineHint("- 민재").label).toBe("목록");
    expect(markdownLineHint("  * 안쪽").label).toBe("목록");
    expect(markdownLineHint("1. 첫째").label).toBe("번호 목록");
    expect(markdownLineHint("- [ ] 고치기").label).toBe("할 일");
    expect(markdownLineHint("> 대사").label).toBe("인용");
    expect(markdownLineHint("---").label).toBe("구분선");
  });
  it("빈 줄과 보통 글은 본문", () => {
    expect(markdownLineHint("").label).toBe("본문");
    expect(markdownLineHint("그냥 글").label).toBe("본문");
  });
});
