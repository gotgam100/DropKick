import { Prec, type Extension } from "@codemirror/state";
import { EditorView } from "@codemirror/view";

/**
 * 한글 입력기가 이미 처리한 백스페이스인가.
 *
 * 맥 웹뷰(최근 macOS)의 한글 입력기는 조합 이벤트 없이 "글자 바꾸기"(insertReplacementText)로 글자를 고친다.
 * '머'에서 백스페이스를 누르면 입력기가 먼저 '머'를 'ㅁ'으로 바꾸고, 그 뒤에 백스페이스 키 누름이
 * keyCode 229(입력기가 처리한 키)로 늦게 온다. 편집기가 이 키 누름까지 백스페이스로 처리하면
 * 남은 'ㅁ'까지 지워져서 글자가 통째로 사라졌다. 입력기가 처리하지 않은 보통 백스페이스는 keyCode 8이다.
 */
export function isImeHandledBackspace(event: { key: string; keyCode: number }): boolean {
  return event.key === "Backspace" && event.keyCode === 229;
}

/** 입력기가 처리한 백스페이스는 편집기 단축키(글자 지우기 등)로 다시 처리하지 않는다. */
export const imeBackspaceGuard: Extension = Prec.highest(
  EditorView.domEventHandlers({
    keydown: (event) => isImeHandledBackspace(event),
  }),
);
