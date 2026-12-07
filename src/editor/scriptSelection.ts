/**
 * 원고 편집기의 선택 칠하기: 워드프로세서처럼 쓰인 글자만 칠한다.
 *
 * 맥 웹뷰가 칠하는 기본 선택은 글자가 아니라 줄 상자를 칠해서, 글 끝 뒤 빈 자리·문단 위 빈 줄(위쪽 여백)·
 * 들여쓴 칸이 들쭉날쭉 칠해지고 씬 번호 같은 장식도 칠해졌다 말았다 했다.
 * 그래서 기본 선택 색은 투명하게 감추고(App.css `.own-selection`), 화면에 그려진 줄의 글자 자리만 받아서 직접 칠한다.
 *  - 원고 글자만: 씬 번호·페이지 나눔·Fountain 기호 같은 장식(편집할 수 없는 위젯)은 뺀다.
 *  - 줄바꿈까지 선택되면 줄 끝(빈 줄은 줄 앞)에 좁은 칸을 하나 칠한다 (워드의 ¶ 자리).
 *  - 화면에 보이는 줄만 그린다. 원고 전체를 선택해도 칠하는 양은 화면 한 장 분량이다.
 * 커서(깜박이는 세로선)는 그대로 웹뷰가 그린다.
 */
import { EditorView, layer, RectangleMarker, type LayerMarker } from "@codemirror/view";

/** 줄바꿈 자리 표시 폭(px, 화면 비율 100% 기준) */
const NEWLINE_WIDTH = 6;

export type Box = { left: number; top: number; right: number; bottom: number };

/**
 * 같은 화면 줄에 붙어 있는 네모들을 하나로 합친다. (글자 꾸밈 등으로 글이 여러 조각이어도 한 칸으로 칠하려고)
 * 겹쳐 칠하면 반투명 색이 진해지므로 꼭 합친다.
 */
export function mergeBoxes(boxes: readonly Box[], tolerance = 2): Box[] {
  // 1) 위치(top)가 거의 같은 것끼리 화면 줄로 묶는다. (줄 끝 칸은 글자 칸과 1px쯤 어긋나기도 한다)
  const sorted = [...boxes].filter((b) => b.right > b.left).sort((a, b) => a.top - b.top);
  const rows: Box[][] = [];
  for (const box of sorted) {
    const row = rows[rows.length - 1];
    if (row && Math.abs(row[0].top - box.top) <= tolerance) row.push(box);
    else rows.push([box]);
  }
  // 2) 화면 줄마다 왼쪽부터 이어 붙인다.
  const out: Box[] = [];
  for (const row of rows) {
    row.sort((a, b) => a.left - b.left);
    let current: Box | null = null;
    for (const box of row) {
      if (current && box.left <= current.right + tolerance) {
        // 높이는 맨 왼쪽(글자) 칸을 따른다. 늘리면 위아래 줄과 겹쳐 그 자리만 진해진다.
        current.right = Math.max(current.right, box.right);
      } else {
        current = { ...box };
        out.push(current);
      }
    }
  }
  return out;
}

/** 글자 네모를 줄 높이만큼으로 늘린다 (글꼴 높이가 줄 간격보다 작아서 줄 사이가 끊겨 보이지 않게) */
export function toLineBox(rect: Box, lineHeight: number): Box {
  const middle = (rect.top + rect.bottom) / 2;
  return { left: rect.left, right: rect.right, top: middle - lineHeight / 2, bottom: middle + lineHeight / 2 };
}

/** CodeMirror의 drawSelection과 같은 기준점 (화면 비율·스크롤을 함께 따른다) */
function baseOf(view: EditorView) {
  const rect = view.scrollDOM.getBoundingClientRect();
  return {
    left: rect.left - view.scrollDOM.scrollLeft * view.scaleX,
    top: rect.top - view.scrollDOM.scrollTop * view.scaleY,
  };
}

/** 줄 안의 원고 글자 텍스트 노드 (편집할 수 없는 장식 안의 글자는 뺀다) */
function textNodesOf(lineEl: HTMLElement): Text[] {
  const out: Text[] = [];
  const walker = document.createTreeWalker(lineEl, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      for (let el = node.parentElement; el && el !== lineEl; el = el.parentElement) {
        if (el.contentEditable === "false") return NodeFilter.FILTER_REJECT;
      }
      return NodeFilter.FILTER_ACCEPT;
    },
  });
  for (let node = walker.nextNode(); node; node = walker.nextNode()) out.push(node as Text);
  return out;
}

function markersFor(view: EditorView): LayerMarker[] {
  const ranges = view.state.selection.ranges.filter((r) => !r.empty);
  if (ranges.length === 0) return [];
  const visible = view.visibleRanges;
  const base = baseOf(view);
  const scaleX = view.scaleX || 1;
  const scaleY = view.scaleY || 1;
  // 줄 높이: CSS 변수 --line(화면 비율과 상관없는 원래 값)에 화면 비율을 곱한다.
  // (계산된 line-height나 defaultLineHeight는 엔진에 따라 화면 비율이 이미 들어가 있기도 해서 쓰지 않는다)
  const cssLine = parseFloat(getComputedStyle(view.contentDOM).getPropertyValue("--line"));
  const lineHeight = (Number.isFinite(cssLine) ? cssLine : view.defaultLineHeight) * scaleY;
  const boxes: Box[] = [];
  const domRange = document.createRange();

  for (const lineEl of Array.from(view.contentDOM.children)) {
    if (!(lineEl instanceof HTMLElement) || !lineEl.classList.contains("cm-line")) continue;
    let from: number;
    try {
      from = view.posAtDOM(lineEl, 0);
    } catch {
      continue;
    }
    const line = view.state.doc.lineAt(from);
    // 화면에 보이는 줄만
    if (!visible.some((v) => v.from <= line.to && v.to >= line.from)) continue;
    for (const range of ranges) {
      if (range.to < line.from || range.from > line.to) continue;
      const a = Math.max(range.from, line.from);
      const z = Math.min(range.to, line.to);
      if (z > a) {
        for (const text of textNodesOf(lineEl)) {
          let start: number;
          try {
            start = view.posAtDOM(text, 0);
          } catch {
            continue;
          }
          const s = Math.max(a, start) - start;
          const e = Math.min(z, start + text.length) - start;
          if (e <= s) continue;
          domRange.setStart(text, s);
          domRange.setEnd(text, e);
          for (const rect of Array.from(domRange.getClientRects())) {
            if (rect.width > 0) boxes.push(toLineBox(rect, lineHeight));
          }
        }
      }
      // 줄바꿈까지 선택됨: 줄 끝(빈 줄은 줄 앞)에 좁은 칸
      if (range.to > line.to && range.from <= line.to) {
        const end = view.coordsAtPos(line.to, -1) ?? view.coordsAtPos(line.to, 1);
        if (end) {
          const box = toLineBox({ left: end.left, right: end.left + NEWLINE_WIDTH * scaleX, top: end.top, bottom: end.bottom }, lineHeight);
          boxes.push(box);
        }
      }
    }
  }

  return mergeBoxes(boxes).map(
    (b) =>
      new RectangleMarker("dk-selection", b.left - base.left, b.top - base.top, b.right - b.left, b.bottom - b.top),
  );
}

/** 원고 편집기에 넣는 확장: 기본 선택 색 감추기 + 글자만 칠하는 층 */
export function scriptSelection() {
  return [
    EditorView.editorAttributes.of({ class: "own-selection" }),
    layer({
      above: false,
      class: "dk-selection-layer",
      markers: markersFor,
      update: (update) => update.selectionSet || update.docChanged || update.viewportChanged || update.focusChanged,
    }),
  ];
}
