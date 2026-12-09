/**
 * 아이패드·아이폰: 손가락으로 꾹 누르면 맥의 우클릭과 같은 메뉴를 띄운다.
 *
 * iOS 웹뷰는 길게 눌러도 contextmenu 신호를 보내지 않는다. 그래서 한 손가락으로
 * LONG_PRESS_MS 동안 거의 움직이지 않고 누르고 있으면, 누른 자리에 contextmenu 신호를 대신 보낸다.
 * 사이드바·수정고·3막 구조 씬 줄처럼 이미 우클릭 메뉴가 있는 곳은 코드를 바꾸지 않고 그대로 열린다.
 *
 * - 글을 쓰는 칸(원고·입력칸)은 iOS 기본 동작(글 고르기·복사·붙이기)을 그대로 둔다.
 * - 3막 구조 칩·막대처럼 꾹 눌러 끌기를 하는 곳은 data-no-longpress로 뺀다.
 * - 메뉴가 뜬 뒤 손가락을 떼면 생기는 클릭은 버린다 (안 그러면 그 클릭이 메뉴를 바로 닫거나 문서를 연다).
 */

export const LONG_PRESS_MS = 480;
/** 이만큼 넘게 움직이면 꾹 누르기가 아니라 스크롤로 본다 */
export const LONG_PRESS_SLOP_PX = 10;

/** 꾹 눌러도 메뉴를 띄우지 않는 곳 */
export function longPressExcluded(target: Element | null): boolean {
  if (!target) return true;
  return Boolean(target.closest(".cm-content, input, textarea, select, [contenteditable='true'], [data-no-longpress]"));
}

export function installLongPressMenu(): void {
  let timer: number | null = null;
  let start: { x: number; y: number; id: number; target: Element } | null = null;
  let swallowUntil = 0;
  /** 메뉴를 띄웠고 손가락이 아직 화면에 있음 */
  let fired = false;

  const clear = () => {
    if (timer !== null) window.clearTimeout(timer);
    timer = null;
    start = null;
  };

  window.addEventListener(
    "pointerdown",
    (e) => {
      clear();
      if (e.pointerType !== "touch" || !e.isPrimary) return;
      const target = e.target as Element | null;
      if (longPressExcluded(target)) return;
      start = { x: e.clientX, y: e.clientY, id: e.pointerId, target: target! };
      timer = window.setTimeout(() => {
        const s = start;
        clear();
        if (!s || !s.target.isConnected) return;
        fired = true;
        s.target.dispatchEvent(
          new MouseEvent("contextmenu", {
            bubbles: true,
            cancelable: true,
            clientX: s.x,
            clientY: s.y,
            button: 2,
            buttons: 2,
          }),
        );
      }, LONG_PRESS_MS);
    },
    true,
  );

  window.addEventListener(
    "pointermove",
    (e) => {
      if (!start || e.pointerId !== start.id) return;
      if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > LONG_PRESS_SLOP_PX) clear();
    },
    true,
  );
  const lift = () => {
    clear();
    if (fired) swallowUntil = Date.now() + 400;
    fired = false;
  };
  window.addEventListener("pointerup", lift, true);
  window.addEventListener("pointercancel", lift, true);
  window.addEventListener("scroll", clear, true);

  // 메뉴를 띄운 뒤 손가락을 뗄 때 오는 클릭은 버린다
  const swallow = (e: Event) => {
    if (Date.now() < swallowUntil) {
      e.preventDefault();
      e.stopPropagation();
      swallowUntil = 0;
    }
  };
  window.addEventListener("click", swallow, true);
}
