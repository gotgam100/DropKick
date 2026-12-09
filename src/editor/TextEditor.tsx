/**
 * 메모, 인물 설정, 시놉시스를 쓰는 일반 글 편집기 (Markdown)
 * 문서마다 편집 상태(되돌리기 기록 포함)를 따로 기억해서, 문서를 오가도 그대로 남는다.
 */
import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import { Compartment, EditorState, type Extension } from "@codemirror/state";
import { markdownPreview } from "./markdownPreview";
import { imeBackspaceGuard } from "./imeGuard";
import { EditorView, drawSelection, keymap, placeholder } from "@codemirror/view";
import { defaultKeymap, history, historyKeymap, redo, undo } from "@codemirror/commands";
import { openSearchPanel, searchKeymap } from "@codemirror/search";
import { koreanSearchPhrases } from "./searchPhrases";
import { searchPanelDrag } from "./searchPanelDrag";
import { markdown } from "@codemirror/lang-markdown";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { Tag, styleTags, tags } from "@lezer/highlight";

/** 목록 기호(- * + 1.)만 따로 칠하려고 붙이는 이름표 (기본은 다른 기호와 같은 흐린 색) */
const listMarkTag = Tag.define();
const listMarkStyle = { props: [styleTags({ ListMark: listMarkTag })] };

export type TextEditorHandle = {
  undo: () => void;
  redo: () => void;
  find: () => void;
  focus: () => void;
};

type Props = {
  docId: string;
  text: string;
  onChange: (docId: string, text: string) => void;
  /** 마크다운 기호를 보여 줄지. 끄면 기호를 숨기고 최종 모양으로 보여 준다 (푸터 Markdown 버튼) */
  showSymbols?: boolean;
  /** 커서가 있는 줄의 글 (푸터 도움말) */
  onLine?: (line: string) => void;
};

/** 기호 숨기기 화면을 켜고 끄는 자리 (문서마다 따로 기억한 상태에도 같은 자리를 쓴다) */
const previewSlot = new Compartment();
const previewFor = (showSymbols: boolean): Extension =>
  showSymbols ? syntaxHighlighting(markdownStyle) : [syntaxHighlighting(finalStyle), markdownPreview];

const textTheme = EditorView.theme({
  "&": { color: "var(--ink)", backgroundColor: "transparent", fontSize: "15px" },
  "&.cm-focused": { outline: "none" },
  ".cm-scroller": { fontFamily: "var(--font-ui)", lineHeight: "1.75", overflow: "visible" },
  ".cm-content": { padding: "0", caretColor: "var(--caret)" },
  ".cm-line": { padding: "0" },
  ".cm-cursor, .cm-dropCursor": { borderLeftColor: "var(--caret)", borderLeftWidth: "2px" },
  "&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground":
    { backgroundColor: "var(--selection)" },
  ".cm-placeholder": { color: "var(--muted)" },
  ".cm-panels": { backgroundColor: "var(--chrome)", color: "var(--ink)" },
});

// 제목(#), 목록, 굵게 등을 보기 좋게
/** 기호를 숨겨도 같은 글자 모양 (제목 크기, 굵게, 기울임, 인용, 링크, 코드) */
const finalSpecs = [
  { tag: tags.heading1, fontSize: "1.6em", fontWeight: "700" },
  { tag: tags.heading2, fontSize: "1.25em", fontWeight: "700" },
  { tag: tags.heading3, fontSize: "1.1em", fontWeight: "700" },
  { tag: tags.strong, fontWeight: "700" },
  { tag: tags.emphasis, fontStyle: "italic" },
  { tag: tags.quote, color: "var(--muted)" },
  { tag: tags.link, color: "var(--caret)", textDecoration: "underline" },
  // `코드`: 고정폭 글꼴은 한글 사이 띄어쓰기가 넓어 보여서, 보통 글꼴에 옅은 바탕으로 구분한다
  {
    tag: tags.monospace,
    backgroundColor: "color-mix(in srgb, var(--muted) 14%, transparent)",
    borderRadius: "4px",
    padding: "1px 3px",
  },
];
/** 기호를 보일 때: 기호는 흐리게, 목록 기호(- 1.)만 강조색. 목록 글은 보통 글자색 */
const markdownStyle = HighlightStyle.define([
  ...finalSpecs,
  { tag: tags.processingInstruction, color: "var(--muted)" },
  { tag: listMarkTag, color: "var(--caret)" },
]);
/** 기호를 숨길 때: 기호는 숨기고, 점 목록의 • 만 강조색 (번호는 보통 글자색) */
const finalStyle = HighlightStyle.define(finalSpecs);

export const TextEditor = forwardRef<TextEditorHandle, Props>(function TextEditor(
  { docId, text, onChange, showSymbols = true, onLine },
  ref,
) {
  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const statesRef = useRef(new Map<string, EditorState>());
  const docIdRef = useRef(docId);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const onLineRef = useRef(onLine);
  onLineRef.current = onLine;
  const showSymbolsRef = useRef(showSymbols);
  showSymbolsRef.current = showSymbols;

  const extensions: Extension = [
    imeBackspaceGuard,
    history(),
    koreanSearchPhrases,
    searchPanelDrag(),
    drawSelection(),
    EditorView.lineWrapping,
    EditorView.contentAttributes.of({ spellcheck: "false", lang: "ko" }),
    placeholder("여기에 쓰세요…"),
    markdown({ extensions: [listMarkStyle] }),
    previewSlot.of(previewFor(showSymbols)),
    keymap.of([...defaultKeymap, ...historyKeymap, ...searchKeymap]),
    textTheme,
    EditorView.updateListener.of((update) => {
      if (update.docChanged) onChangeRef.current(docIdRef.current, update.state.doc.toString());
      if (update.docChanged || update.selectionSet || update.focusChanged) {
        const state = update.state;
        onLineRef.current?.(state.doc.lineAt(state.selection.main.head).text);
      }
    }),
  ];

  const stateFor = (id: string, value: string) => {
    const cached = statesRef.current.get(id);
    // 바깥에서 내용이 바뀌었으면(다시 열기 등) 새로 만든다.
    if (cached && cached.doc.toString() === value) return cached;
    return EditorState.create({ doc: value, extensions });
  };

  useImperativeHandle(ref, () => ({
    undo: () => viewRef.current && undo(viewRef.current),
    redo: () => viewRef.current && redo(viewRef.current),
    find: () => viewRef.current && openSearchPanel(viewRef.current),
    focus: () => viewRef.current?.focus(),
  }));

  useEffect(() => {
    if (!hostRef.current) return;
    const view = new EditorView({ state: stateFor(docId, text), parent: hostRef.current });
    viewRef.current = view;
    view.focus();
    return () => {
      statesRef.current.set(docIdRef.current, view.state);
      view.destroy();
      viewRef.current = null;
    };
    // 편집기는 한 번만 만들고, 문서는 아래에서 바꾼다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 다른 문서를 열면: 지금 상태를 기억해 두고, 그 문서의 상태로 바꾼다.
  useEffect(() => {
    const view = viewRef.current;
    if (!view || docIdRef.current === docId) return;
    statesRef.current.set(docIdRef.current, view.state);
    docIdRef.current = docId;
    view.setState(stateFor(docId, text));
    // 기억해 둔 상태는 그때의 보기 방식이라, 지금 보기 방식으로 맞춘다
    view.dispatch({ effects: previewSlot.reconfigure(previewFor(showSymbolsRef.current)) });
    view.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docId]);

  // 바깥에서 내용이 바뀌면 (예: 이름을 바꿔 첫 제목이 바뀜) 편집기에도 반영한다.
  useEffect(() => {
    const view = viewRef.current;
    if (!view || docIdRef.current !== docId) return;
    const current = view.state.doc.toString();
    if (current !== text) view.dispatch({ changes: { from: 0, to: current.length, insert: text } });
  }, [docId, text]);

  // 푸터 Markdown 버튼으로 보기 방식을 바꾸면 지금 문서에 바로 반영한다
  useEffect(() => {
    viewRef.current?.dispatch({ effects: previewSlot.reconfigure(previewFor(showSymbols)) });
  }, [showSymbols]);

  return <div className={`text-editor-host${showSymbols ? "" : " md-preview"}`} ref={hostRef} />;
});
