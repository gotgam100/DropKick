/**
 * 일반 문서(Markdown)의 "기호 숨기기" 화면.
 * 푸터의 Markdown 버튼을 끄면, 글(파일)은 그대로 두고 화면에서만 마크다운 기호를 숨겨
 * 최종 모양(제목은 크게, 굵게·기울임, 목록 점, 인용 선, 구분선)으로 보여 준다.
 * 기호를 숨긴 채로도 그대로 고칠 수 있다.
 */
import { syntaxTree } from "@codemirror/language";
import type { EditorState, Extension, Range } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView, ViewPlugin, type ViewUpdate, WidgetType } from "@codemirror/view";

/** 숨길 자리. hide: 기호를 숨김, bullet: 목록 기호를 점으로, hr: 구분선, quote: 인용 줄 */
export type PreviewMark = { from: number; to: number; kind: "hide" | "bullet" | "hr" | "quote" };

/** 줄 글에서 위치 뒤에 이어지는 띄어쓰기 하나까지 (제목 `# `, 인용 `> `의 띄어쓰기도 함께 숨긴다) */
function withSpace(state: EditorState, to: number) {
  const line = state.doc.lineAt(to);
  return to < line.to && state.sliceDoc(to, to + 1) === " " ? to + 1 : to;
}

/** 문서에서 숨기거나 바꿔 그릴 자리를 찾는다 (순수 함수, 위치 순서대로) */
export function previewMarks(state: EditorState, from = 0, to = state.doc.length): PreviewMark[] {
  const marks: PreviewMark[] = [];
  const quoteLines = new Set<number>();
  syntaxTree(state).iterate({
    from,
    to,
    enter: (node) => {
      const parent = node.node.parent?.name ?? "";
      switch (node.name) {
        case "HeaderMark":
          // 아래줄 제목(=== ---)의 밑줄도 숨긴다
          marks.push({ from: node.from, to: withSpace(state, node.to), kind: "hide" });
          break;
        case "EmphasisMark":
        case "CodeMark":
        case "CodeInfo":
        case "StrikethroughMark":
          marks.push({ from: node.from, to: node.to, kind: "hide" });
          break;
        case "LinkMark":
        case "URL":
        case "LinkTitle":
          // [글](주소): 글만 남긴다. <주소>는 꺾쇠만 숨긴다
          if (parent === "Link" || parent === "Image" || node.name === "LinkMark")
            marks.push({ from: node.from, to: node.to, kind: "hide" });
          break;
        case "Escape":
          // \* 같은 글자 그대로 쓰기: 앞의 \ 만 숨긴다
          marks.push({ from: node.from, to: node.from + 1, kind: "hide" });
          break;
        case "ListMark":
          if (parent === "ListItem" && node.node.parent?.parent?.name === "BulletList")
            marks.push({ from: node.from, to: node.to, kind: "bullet" });
          break;
        case "QuoteMark": {
          const line = state.doc.lineAt(node.from).number;
          if (!quoteLines.has(line)) {
            quoteLines.add(line);
            const start = state.doc.line(line).from;
            marks.push({ from: start, to: start, kind: "quote" });
          }
          marks.push({ from: node.from, to: withSpace(state, node.to), kind: "hide" });
          break;
        }
        case "HorizontalRule":
          marks.push({ from: node.from, to: node.to, kind: "hr" });
          break;
      }
    },
  });
  return marks.sort((a, b) => a.from - b.from || a.to - b.to);
}

class BulletWidget extends WidgetType {
  eq() {
    return true;
  }
  toDOM() {
    const span = document.createElement("span");
    span.className = "cm-md-bullet";
    span.textContent = "•";
    return span;
  }
}

class RuleWidget extends WidgetType {
  eq() {
    return true;
  }
  toDOM() {
    const span = document.createElement("span");
    span.className = "cm-md-hr";
    return span;
  }
}

const hide = Decoration.replace({});
const bullet = Decoration.replace({ widget: new BulletWidget() });
const rule = Decoration.replace({ widget: new RuleWidget() });
const quoteLine = Decoration.line({ class: "cm-md-quote" });

function build(view: EditorView): DecorationSet {
  const ranges: Range<Decoration>[] = [];
  for (const { from, to } of view.visibleRanges) {
    for (const m of previewMarks(view.state, from, to)) {
      if (m.kind === "quote") ranges.push(quoteLine.range(m.from));
      else if (m.to > m.from) ranges.push((m.kind === "bullet" ? bullet : m.kind === "hr" ? rule : hide).range(m.from, m.to));
    }
  }
  return Decoration.set(ranges, true);
}

const previewPlugin = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;
    constructor(view: EditorView) {
      this.decorations = build(view);
    }
    update(update: ViewUpdate) {
      if (update.docChanged || update.viewportChanged || syntaxTree(update.startState) !== syntaxTree(update.state))
        this.decorations = build(update.view);
    }
  },
  { decorations: (v) => v.decorations },
);

/** 기호를 숨긴 화면 (숨긴 기호는 커서가 한 번에 건너뛴다) */
export const markdownPreview: Extension = [
  previewPlugin,
  EditorView.atomicRanges.of((view) => view.plugin(previewPlugin)?.decorations ?? Decoration.none),
];
