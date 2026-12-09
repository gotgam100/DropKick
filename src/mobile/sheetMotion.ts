/**
 * 아이폰: 시트·대화상자가 닫힐 때 아래로 내려가는 애니메이션.
 *
 * 대화상자는 React가 곧바로 지워서 CSS만으로는 닫히는 모습을 그릴 수 없다.
 * 그래서 지워지는 순간 같은 모양의 복사본(누를 수 없음)을 잠깐 띄워 내려 보낸 뒤 지운다.
 * 열릴 때(아래에서 올라옴)는 mobile.css의 애니메이션만으로 된다.
 */

/** 닫힐 때 내려가는 바탕 (그 안의 창·시트가 함께 내려간다) */
export const LEAVING_SELECTOR = ".dialog-backdrop, .phone-sheet-backdrop, .guide-dialog-backdrop";

/** 내려가는 데 걸리는 시간보다 조금 길게: animationend가 안 오더라도 복사본을 지운다 */
const LEAVE_FALLBACK_MS = 450;

function reducedMotion(): boolean {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

function showLeaving(node: HTMLElement) {
  const ghost = node.cloneNode(true) as HTMLElement;
  ghost.classList.add("sheet-leaving");
  ghost.setAttribute("aria-hidden", "true");
  ghost.inert = true;
  ghost.style.pointerEvents = "none";
  document.body.appendChild(ghost);
  let done = false;
  const remove = () => {
    if (done) return;
    done = true;
    ghost.remove();
  };
  ghost.addEventListener("animationend", (e) => {
    if (e.target === ghost) remove();
  });
  window.setTimeout(remove, LEAVE_FALLBACK_MS);
}

export function installSheetMotion() {
  const observer = new MutationObserver((records) => {
    if (reducedMotion()) return;
    for (const record of records) {
      record.removedNodes.forEach((node) => {
        if (!(node instanceof HTMLElement)) return;
        if (node.classList.contains("sheet-leaving")) return;
        // 손가락으로 쓸어내려 이미 내려간 시트는 다시 그리지 않는다
        if (node.classList.contains("no-leave-motion")) return;
        // 아이폰 설정은 탭처럼 바로 바뀐다 (내려가지 않음)
        if (node.querySelector(".settings-mac")) return;
        // 화면에 붙어 있지 않던 것(이미 옮겨진 것)은 빼고, 지워진 바탕만
        if (node.isConnected) return;
        if (node.matches(LEAVING_SELECTOR)) showLeaving(node);
      });
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });
}
