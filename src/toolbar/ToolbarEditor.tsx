/**
 * 도구 막대 편집 창: 도구 막대 오른쪽 끝 ⋮를 누르면 그 아래에 뜬다.
 * 스위치로 버튼을 켜고 끄고, 왼쪽 ⠿를 끌어 순서를 바꾼다. 바꾸는 대로 도구 막대에 바로 보인다.
 * (맥 앱은 HTML 끌어 놓기가 안 돼서 포인터 이벤트로 직접 옮긴다)
 */
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { Switch } from "../settings/settingsUi";
import { DEFAULT_TOOLBAR, MAX_TOOLS, TOOL_LABELS, moveTool, toggleTool, visibleTools, type ToolEntry, type ToolId } from "./toolbarTools";

const ROW_H = 34;

export function ToolbarEditor({
  entries,
  onChange,
  onClose,
  anchor,
  icon,
}: {
  entries: ToolEntry[];
  onChange: (next: ToolEntry[]) => void;
  onClose: () => void;
  /** ⋮ 버튼 자리 (창의 오른쪽 끝을 여기에 맞춘다) */
  anchor: { right: number; top: number };
  icon: (id: ToolId) => ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{ from: number; to: number; dy: number } | null>(null);
  const full = visibleTools(entries).length >= MAX_TOOLS;

  // 바깥을 누르거나 Esc를 누르면 닫는다
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (ref.current?.contains(target)) return;
      if ((target as Element).closest?.(".toolbar-more-button")) return;
      onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("pointerdown", onDown, true);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const startDrag = (e: ReactPointerEvent, index: number) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const startY = e.clientY;
    let current = { from: index, to: index, dy: 0 };
    setDrag(current);
    const move = (ev: PointerEvent) => {
      // 버튼이 떼어졌는데 손 뗌이 안 온 경우(트랙패드 탭)는 끌기를 끝낸다 (tapFix.ts)
      if ((ev.buttons & 1) === 0) return finish();
      const dy = ev.clientY - startY;
      const to = Math.max(0, Math.min(entries.length - 1, index + Math.round(dy / ROW_H)));
      current = { from: index, to, dy };
      setDrag(current);
    };
    const finish = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", finish);
      setDrag(null);
      if (current.to !== current.from) onChange(moveTool(entries, current.from, current.to));
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", finish);
  };

  /** 끄는 동안 다른 줄이 비켜 서는 거리 */
  const shiftOf = (i: number): number => {
    if (!drag || i === drag.from) return 0;
    if (drag.from < drag.to && i > drag.from && i <= drag.to) return -ROW_H;
    if (drag.from > drag.to && i >= drag.to && i < drag.from) return ROW_H;
    return 0;
  };

  return (
    <div
      ref={ref}
      className="toolbar-editor"
      role="dialog"
      aria-label="도구 막대 편집"
      style={{ top: anchor.top, right: Math.max(8, window.innerWidth - anchor.right) }}
    >
      <div className="toolbar-editor-title">도구 막대 편집</div>
      <div className="toolbar-editor-sub">스위치로 켜고 끄고, 줄 왼쪽의 점을 끌어 순서를 바꿔요. (최대 {MAX_TOOLS}개)</div>
      <div className={`toolbar-editor-list${drag ? " dragging" : ""}`}>
        {entries.map((entry, i) => (
          <div
            key={entry.id}
            className={`toolbar-editor-row${entry.on ? "" : " off"}${drag?.from === i ? " lifted" : ""}`}
            style={{
              height: ROW_H,
              transform: `translateY(${drag?.from === i ? drag.dy : shiftOf(i)}px)`,
            }}
          >
            <span
              className="toolbar-editor-handle"
              aria-label={`${TOOL_LABELS[entry.id]} 순서 바꾸기`}
              onPointerDown={(e) => startDrag(e, i)}
            >
              ⠿
            </span>
            <span className="toolbar-editor-icon">{icon(entry.id)}</span>
            <span className="toolbar-editor-name">{TOOL_LABELS[entry.id]}</span>
            <Switch
              checked={entry.on}
              label={TOOL_LABELS[entry.id]}
              disabled={!entry.on && full}
              onChange={() => onChange(toggleTool(entries, entry.id))}
            />
          </div>
        ))}
      </div>
      <div className="toolbar-editor-foot">
        <button type="button" className="toolbar-editor-reset" onClick={() => onChange(DEFAULT_TOOLBAR.map((t) => ({ ...t })))}>
          기본값으로
        </button>
      </div>
    </div>
  );
}
