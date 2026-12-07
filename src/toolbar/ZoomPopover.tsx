/**
 * 도구 막대의 돋보기(화면 비율) 버튼을 누르면 아래에 펼쳐지는 작은 칸: − 100% +
 * 가운데 숫자를 누르면 기본 크기(100%). 나눈 화면의 원고는 좁으면 경계선을 옮겨 100%가 들어가게 한다. 바깥을 누르거나 Esc를 누르면 닫힌다.
 */
import { useEffect, useRef } from "react";

export function ZoomPopover({
  at,
  zoom,
  enabled,
  onStep,
  onReset,
  onClose,
}: {
  /** 돋보기 버튼의 가운데와 아래 끝 */
  at: { center: number; top: number };
  zoom: number;
  /** 통계·3막 구조·수정고 화면은 비율이 없어서 흐리게 */
  enabled: boolean;
  onStep: (direction: 1 | -1) => void;
  onReset: () => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const target = e.target as Element;
      if (ref.current?.contains(target)) return;
      if (target.closest?.(".toolbar-zoom-button")) return;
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

  // 창 오른쪽 끝을 넘지 않게
  const width = 132;
  const left = Math.min(Math.max(8, at.center - width / 2), window.innerWidth - width - 8);

  return (
    <div
      ref={ref}
      className={enabled ? "zoom-pop" : "zoom-pop disabled"}
      role="dialog"
      aria-label="화면 비율"
      style={{ top: at.top, left, width }}
      title={enabled ? "⌘+ / ⌘-, ⌘0 기본 크기" : "이 화면은 화면 비율을 바꿀 수 없어요"}
    >
      <button type="button" aria-label="화면 축소" disabled={!enabled} onMouseDown={(e) => e.preventDefault()} onClick={() => onStep(-1)}>
        −
      </button>
      <button
        type="button"
        className="zoom-pop-value"
        aria-label="기본 크기 (100%)"
        disabled={!enabled}
        onMouseDown={(e) => e.preventDefault()}
        onClick={onReset}
      >
        {zoom}%
      </button>
      <button type="button" aria-label="화면 확대" disabled={!enabled} onMouseDown={(e) => e.preventDefault()} onClick={() => onStep(1)}>
        +
      </button>
    </div>
  );
}
