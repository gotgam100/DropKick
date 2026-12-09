/**
 * 도구 막대 끝 ⋯ 메뉴: 창이 좁아 가려진 도구를 여기서 누른다. 맨 아래 "도구 막대 편집…".
 * (가려진 도구가 없으면 ⋮ 버튼이 바로 도구 막대 편집 창을 연다)
 */
import { useEffect, useRef, type ReactNode } from "react";
import { TOOL_LABELS, type ToolId } from "./toolbarTools";

export function ToolbarOverflowMenu({
  tools,
  activeOf,
  anchor,
  icon,
  onPick,
  onEdit,
  onClose,
}: {
  tools: ToolId[];
  activeOf: (id: ToolId) => boolean;
  /** ⋯ 버튼 자리 (메뉴 오른쪽 끝을 여기에 맞춘다) */
  anchor: { right: number; top: number };
  icon: (id: ToolId) => ReactNode;
  onPick: (id: ToolId) => void;
  onEdit: () => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const target = e.target as Element;
      if (ref.current?.contains(target)) return;
      if (target.closest?.(".toolbar-more-button")) return;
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

  return (
    <div
      ref={ref}
      className="tree-menu toolbar-overflow-menu"
      role="menu"
      style={{ right: Math.max(8, window.innerWidth - anchor.right), top: anchor.top }}
    >
      {tools.map((id) => (
        <button
          key={id}
          type="button"
          role="menuitem"
          className={activeOf(id) ? "active" : undefined}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onPick(id)}
        >
          <span className="toolbar-overflow-icon">{icon(id)}</span>
          {TOOL_LABELS[id]}
        </button>
      ))}
      <hr />
      <button type="button" role="menuitem" onMouseDown={(e) => e.preventDefault()} onClick={onEdit}>
        도구 막대 편집…
      </button>
    </div>
  );
}
