/**
 * 어떤 기기에서 돌고 있는지 (맥 / 아이패드 / 아이폰).
 * 아이패드·아이폰에서는 <html>에 `touch`와 `device-ipad`·`device-iphone`을 붙여 CSS가 손가락용 크기·배치를 쓴다.
 * 맥(`device-desktop`)은 아무것도 바뀌지 않는다.
 */

export type Device = "desktop" | "ipad" | "iphone";

type NavLike = { userAgent: string; maxTouchPoints?: number };

/**
 * 아이패드의 웹뷰는 맥과 같은 "Macintosh" 브라우저 이름을 쓰므로 손가락 터치 수로 가른다(맥은 0).
 */
export function detectDevice(nav: NavLike): Device {
  const ua = nav.userAgent;
  if (/iPhone|iPod/.test(ua)) return "iphone";
  if (/iPad/.test(ua)) return "ipad";
  if (/Macintosh/.test(ua) && (nav.maxTouchPoints ?? 0) > 1) return "ipad";
  return "desktop";
}

export const DEVICE: Device = typeof navigator === "undefined" ? "desktop" : detectDevice(navigator);
export const IS_IPAD = DEVICE === "ipad";
export const IS_IPHONE = DEVICE === "iphone";
export const IS_TOUCH_DEVICE = DEVICE !== "desktop";

/**
 * 아이패드에서 이 폭보다 좁으면 사이드바를 원고 옆에 붙이지 않고 원고 위에 띄운다.
 * 아이패드 미니 가로(1133pt)는 띄우고, 11형(1180~1210pt)·13형은 옆에 붙인다.
 */
export const FLOATING_SIDEBAR_MAX_WIDTH = 1160;

export function floatingSidebarFor(device: Device, windowWidth: number): boolean {
  return device === "ipad" && windowWidth < FLOATING_SIDEBAR_MAX_WIDTH;
}

/** 아이폰 원고 보기 방식: 폰 폭에 맞춰 줄을 다시 바꿈 / PDF와 같은 종이 그대로 */
export type PhoneScriptView = "fit" | "paper";

const PHONE_VIEW_KEY = "dropkick.phone.scriptView";

export function readPhoneScriptView(): PhoneScriptView {
  try {
    return localStorage.getItem(PHONE_VIEW_KEY) === "paper" ? "paper" : "fit";
  } catch {
    return "fit";
  }
}

export function writePhoneScriptView(view: PhoneScriptView) {
  try {
    localStorage.setItem(PHONE_VIEW_KEY, view);
  } catch {
    // 기억하지 못해도 동작에는 문제없다.
  }
}

export function installDeviceClass() {
  const root = document.documentElement;
  root.classList.add(`device-${DEVICE}`);
  if (IS_TOUCH_DEVICE) root.classList.add("touch");
}
