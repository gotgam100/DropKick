/**
 * 아이패드·아이폰 전용 화면 부품. 맥에서는 쓰지 않는다 (맥은 메뉴 막대가 있다).
 *
 * - SettingsButton / FileMenuButton: 아이패드 도구 막대 왼쪽 톱니(설정 창) · 열린 폴더(새 프로젝트·열기·저장·가져오기·PDF·Word·정보·이용약관 및 정책)
 * - PhoneTopBar / PhoneTabBar / PhoneMoreSheet / PhoneElementBar: 아이폰 한 화면 배치
 *
 * 메뉴 명령은 맥 메뉴와 같은 "menu" 이벤트로 보내서, 처리하는 코드(useProject.ts, App.tsx)를 그대로 쓴다.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { emit } from "@tauri-apps/api/event";
import { EditorView } from "@codemirror/view";
import { formatAvailability } from "../editor/scriptView";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { LINE_STYLES, STYLE_LABELS, type LineStyle } from "../editor/styles";
import type { PhoneScriptView } from "../platform";
import "./mobile.css";

/** 맥 메뉴 항목과 같은 이름(lib.rs build_menu)으로 보낸다 */
export function runMenuCommand(id: string) {
  if (isTauri()) void emit("menu", id);
}

/** 이용약관·개인정보 처리방침·고객지원·오픈소스 라이선스 웹페이지 (Safari로 연다) */
export const POLICY_URL = "https://gotgam100.github.io/DropKick/";

/** 이용약관 및 정책 페이지를 Safari(기본 브라우저)로 연다 */
export function openPolicies() {
  if (!isTauri()) {
    window.open(POLICY_URL, "_blank", "noopener,noreferrer");
    return;
  }
  // iOS에서는 opener 플러그인이 main 스레드 밖에서 링크를 열어서, 앱의 open_external 명령(lib.rs)으로 연다
  void invoke("open_external", { url: POLICY_URL }).catch(() => window.open(POLICY_URL, "_blank", "noopener,noreferrer"));
}

type MenuItem = { id: string; label: string } | "divider";

const FILE_MENU: MenuItem[] = [
  { id: "new_project", label: "새 프로젝트" },
  { id: "open", label: "프로젝트 열기…" },
  { id: "save", label: "저장" },
  { id: "save_as", label: "다른 이름으로 저장…" },
  "divider",
  { id: "import_document", label: "외부 시나리오 가져오기…" },
  { id: "import_fountain", label: "Fountain 가져오기…" },
  "divider",
  { id: "export_pdf", label: "PDF 내보내기…" },
  { id: "export_docx", label: "Word 내보내기…" },
  "divider",
  { id: "about_dropkick", label: "DropKick 정보" },
  { id: "open_policies", label: "이용약관 및 정책" },
];

/** 아이패드 톱니: 설정 창만 바로 연다 */
export function SettingsButton() {
  return (
    <button
      type="button"
      className="style-button icon-button"
      title="설정"
      aria-label="설정"
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => runMenuCommand("open_settings")}
    >
      <svg className="toolbar-icon" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" aria-hidden="true">
        <path d="M12.39 6.64 L14.31 6.92 L14.31 9.08 L12.39 9.36 L12.07 10.15 L13.23 11.69 L11.69 13.23 L10.15 12.07 L9.36 12.39 L9.08 14.31 L6.92 14.31 L6.64 12.39 L5.85 12.07 L4.31 13.23 L2.77 11.69 L3.93 10.15 L3.61 9.36 L1.69 9.08 L1.69 6.92 L3.61 6.64 L3.93 5.85 L2.77 4.31 L4.31 2.77 L5.85 3.93 L6.64 3.61 L6.92 1.69 L9.08 1.69 L9.36 3.61 L10.15 3.93 L11.69 2.77 L13.23 4.31 L12.07 5.85Z" />
        <circle cx="8" cy="8" r="2" />
      </svg>
    </button>
  );
}

/** 아이패드 열린 폴더: 파일 메뉴 (새 프로젝트·열기·저장·가져오기·내보내기·정보) */
export function FileMenuButton() {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  return (
    <>
      <button
        type="button"
        className={`style-button icon-button${at ? " active" : ""}`}
        title="파일"
        aria-label="파일"
        aria-expanded={Boolean(at)}
        onMouseDown={(e) => e.preventDefault()}
        onClick={(e) => {
          if (at) return setAt(null);
          const rect = e.currentTarget.getBoundingClientRect();
          setAt({ x: rect.left, y: rect.bottom + 6 });
        }}
      >
        <svg className="toolbar-icon" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
          <path d="M1.8 12.6V3.9a1 1 0 0 1 1-1h3.1l1.4 1.5h4.9a1 1 0 0 1 1 1v1.4" />
          <path d="M1.8 12.6 3.6 7.4a1 1 0 0 1 .95-.7h9.6a.7.7 0 0 1 .66.93l-1.6 4.5a.7.7 0 0 1-.66.47H1.8Z" />
        </svg>
      </button>
      {at && (
        <div className="icon-popover-backdrop" onMouseDown={() => setAt(null)}>
          <div className="tree-menu file-menu" role="menu" style={{ left: at.x, top: at.y }} onMouseDown={(e) => e.stopPropagation()}>
            {FILE_MENU.map((item, i) =>
              item === "divider" ? (
                <div key={`d${i}`} className="file-menu-divider" />
              ) : (
                <button
                  key={item.id}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setAt(null);
                    if (item.id === "open_policies") openPolicies();
                    else runMenuCommand(item.id);
                  }}
                >
                  {item.label}
                </button>
              ),
            )}
          </div>
        </div>
      )}
    </>
  );
}

// ---------- 아이폰 ----------

export type PhoneTab = "script" | "list" | "structure" | "stats";

const TAB_ICONS: Record<Exclude<PhoneTab, "stats">, ReactNode> = {
  script: (
    <>
      <path d="M6 3h8l4 4v14H6z" />
      <path d="M9 11h6M9 15h6" />
    </>
  ),
  list: (
    <>
      <path d="M9 6h11M9 12h11M9 18h11" />
      <circle cx="4.5" cy="6" r=".8" />
      <circle cx="4.5" cy="12" r=".8" />
      <circle cx="4.5" cy="18" r=".8" />
    </>
  ),
  structure: (
    <>
      <rect x="3" y="4.5" width="18" height="15" rx="2.5" />
      <path d="M9 4.5v15M15 4.5v15" />
    </>
  ),
};

const GEAR = (
  <>
    <circle cx="12" cy="12" r="3" />
    <path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7" />
    <circle cx="12" cy="12" r="6.6" />
  </>
);

/** 아래 탭 막대: 통계는 더보기(⋯) 안으로 옮기고 그 자리에 설정 */
type PhoneTabItem = Exclude<PhoneTab, "stats"> | "settings";
const TAB_LABELS: Record<PhoneTabItem, string> = { script: "원고", list: "목록", structure: "3막 구조", settings: "설정" };
const TAB_BAR_ICONS: Record<PhoneTabItem, ReactNode> = { ...TAB_ICONS, settings: GEAR };

/** 더보기 시트 줄 앞 기호 (20px) */
const SHEET_ICONS = {
  pdf: (
    <>
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
      <path d="M14 3v5h5M12 11v6M9.5 14.5 12 17l2.5-2.5" />
    </>
  ),
  word: (
    <>
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
      <path d="M14 3v5h5M8.5 12l1.2 5 1.3-3.5 1.3 3.5 1.2-5" />
    </>
  ),
  revision: (
    <>
      <rect x="3.5" y="4" width="17" height="5" rx="1.2" />
      <path d="M5 9v9.5a1.5 1.5 0 0 0 1.5 1.5h11a1.5 1.5 0 0 0 1.5-1.5V9M10 13h4" />
    </>
  ),
  scriptSettings: (
    <>
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
      <path d="M14 3v5h5M9 12.5h6M9 16h4" />
    </>
  ),
  stats: <path d="M5 19V11M10 19V6M15 19v-9M20 19H4" />,
  guide: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M9.6 9.6a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .8-1 1.5v.6M12 16.8v.1" />
    </>
  ),
  newProject: (
    <>
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
      <path d="M14 3v5h5M12 11v6M9 14h6" />
    </>
  ),
  open: <path d="M3.5 7.5V18a1.5 1.5 0 0 0 1.5 1.5h14a1.5 1.5 0 0 0 1.5-1.5V9.5A1.5 1.5 0 0 0 19 8h-7l-2-2.5H5A1.5 1.5 0 0 0 3.5 7v.5Z" />,
  save: (
    <>
      <path d="M5 4h11l3 3v12a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1z" />
      <path d="M8 4v5h7V4M8 20v-6h8v6" />
    </>
  ),
  saveAs: (
    <>
      <path d="M5 4h11l3 3v5M5 4v15a1 1 0 0 0 1 1h6" />
      <path d="M8 4v5h7V4M17 15v6M14 18h6" />
    </>
  ),
  about: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 11v5.5M12 7.8v.2" />
    </>
  ),
  policies: (
    <>
      <path d="M12 3.5 5 6v5.5c0 4.2 3 7.6 7 9 4-1.4 7-4.8 7-9V6z" />
      <path d="M9 12l2.2 2.2L15.5 10" />
    </>
  ),
} satisfies Record<string, ReactNode>;

function SheetIcon({ children }: { children: ReactNode }) {
  return (
    <svg className="phone-sheet-icon" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}

export function PhoneTabBar({
  current,
  settingsOpen,
  onPick,
  onSettings,
}: {
  current: PhoneTab;
  /** 설정 창이 떠 있으면 "설정" 탭이 켜진다 */
  settingsOpen: boolean;
  onPick: (tab: PhoneTab) => void;
  /** 설정 탭: 닫혀 있으면 열고, 떠 있으면 닫는다 */
  onSettings: () => void;
}) {
  return (
    <nav className="phone-tabs" aria-label="화면">
      {(Object.keys(TAB_LABELS) as PhoneTabItem[]).map((tab) => (
        <button
          key={tab}
          type="button"
          className={(settingsOpen ? tab === "settings" : tab === current) ? "on" : ""}
          aria-current={settingsOpen ? tab === "settings" : tab === current}
          onClick={() => (tab === "settings" ? onSettings() : onPick(tab))}
        >
          <Icon>{TAB_BAR_ICONS[tab]}</Icon>
          {TAB_LABELS[tab]}
        </button>
      ))}
    </nav>
  );
}

export function PhoneTopBar({
  title,
  editing,
  onDone,
  onMore,
}: {
  title: string;
  /** 원고·문서를 고치는 중(키보드가 떠 있음)이면 왼쪽에 "완료" */
  editing: boolean;
  onDone: () => void;
  onMore: () => void;
}) {
  return (
    <header className="phone-top">
      <span className="phone-top-side">
        {editing && (
          <button type="button" className="phone-text-button" onMouseDown={(e) => e.preventDefault()} onClick={onDone}>
            완료
          </button>
        )}
      </span>
      <span className="phone-top-title">{title}</span>
      <span className="phone-top-side phone-top-right">
        <button type="button" className="phone-icon-button" aria-label="더보기" onMouseDown={(e) => e.preventDefault()} onClick={onMore}>
          <Icon>
            <circle cx="5" cy="12" r="1.3" />
            <circle cx="12" cy="12" r="1.3" />
            <circle cx="19" cy="12" r="1.3" />
          </Icon>
        </button>
      </span>
    </header>
  );
}

export function PhoneMoreSheet({
  view,
  onViewChange,
  onClose,
  onScriptSettings,
  onStats,
  onNewRevision,
  onGuide,
}: {
  view: PhoneScriptView;
  onViewChange: (view: PhoneScriptView) => void;
  onClose: () => void;
  onScriptSettings: () => void;
  onStats: () => void;
  onNewRevision: () => void;
  onGuide: () => void;
}) {
  const pick = (fn: () => void) => () => {
    onClose();
    fn();
  };
  const swipe = useSwipeToClose(onClose);
  return (
    <div className="phone-sheet-backdrop" ref={swipe.backdropRef} onClick={onClose}>
      <div
        className="phone-sheet"
        role="dialog"
        aria-label="더보기"
        ref={swipe.sheetRef}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="phone-sheet-grab" />
        <div className="phone-sheet-label">원고 보기 방식</div>
        <div className="phone-seg" role="radiogroup" aria-label="원고 보기 방식">
          <button type="button" role="radio" aria-checked={view === "fit"} className={view === "fit" ? "on" : ""} onClick={() => onViewChange("fit")}>
            폰 맞춤
          </button>
          <button type="button" role="radio" aria-checked={view === "paper"} className={view === "paper" ? "on" : ""} onClick={() => onViewChange("paper")}>
            종이(PDF와 같게)
          </button>
        </div>
        <p className="phone-sheet-note">
          {view === "fit" ? "폰 폭에 맞춰 줄을 바꿔 크게 보여요. 줄바꿈은 PDF와 다를 수 있어요." : "PDF와 똑같은 쪽 모양으로 보여요. 글씨는 작아요."}
        </p>
        <div className="phone-sheet-group">
          <button type="button" onClick={pick(() => runMenuCommand("export_pdf"))}><SheetIcon>{SHEET_ICONS.pdf}</SheetIcon>PDF로 내보내기</button>
          <button type="button" onClick={pick(() => runMenuCommand("export_docx"))}><SheetIcon>{SHEET_ICONS.word}</SheetIcon>Word로 내보내기</button>
        </div>
        <div className="phone-sheet-group">
          <button type="button" onClick={pick(onNewRevision)}><SheetIcon>{SHEET_ICONS.revision}</SheetIcon>수정고로 보관</button>
          <button type="button" onClick={pick(onScriptSettings)}><SheetIcon>{SHEET_ICONS.scriptSettings}</SheetIcon>스크립트 설정</button>
          <button type="button" onClick={pick(onStats)}><SheetIcon>{SHEET_ICONS.stats}</SheetIcon>통계</button>
          <button type="button" onClick={pick(onGuide)}><SheetIcon>{SHEET_ICONS.guide}</SheetIcon>작성 가이드</button>
        </div>
        <div className="phone-sheet-group">
          <button type="button" onClick={pick(() => runMenuCommand("new_project"))}><SheetIcon>{SHEET_ICONS.newProject}</SheetIcon>새 프로젝트</button>
          <button type="button" onClick={pick(() => runMenuCommand("open"))}><SheetIcon>{SHEET_ICONS.open}</SheetIcon>프로젝트 열기</button>
          <button type="button" onClick={pick(() => runMenuCommand("save"))}><SheetIcon>{SHEET_ICONS.save}</SheetIcon>저장</button>
          <button type="button" onClick={pick(() => runMenuCommand("save_as"))}><SheetIcon>{SHEET_ICONS.saveAs}</SheetIcon>다른 이름으로 저장</button>
        </div>
        <div className="phone-sheet-group">
          <button type="button" onClick={pick(() => runMenuCommand("about_dropkick"))}><SheetIcon>{SHEET_ICONS.about}</SheetIcon>DropKick 정보</button>
          <button type="button" onClick={pick(openPolicies)}><SheetIcon>{SHEET_ICONS.policies}</SheetIcon>이용약관 및 정책</button>
        </div>
      </div>
    </div>
  );
}

/** 아래 탭 순서 (옆으로 쓸어 넘길 때) */
export const PHONE_TAB_ORDER = ["script", "list", "structure", "settings"] as const;
export type PhoneTabStop = (typeof PHONE_TAB_ORDER)[number];

/** 옆으로 쓸어 넘기는 기준: 이만큼 가로로, 세로보다 두 배 넘게, 짧은 시간 안에 */
const TAB_SWIPE_PX = 60;
const TAB_SWIPE_MS = 600;

/** 손가락 아래에 옆으로 스크롤되는 칸이 있으면 그 칸을 스크롤하게 두고 탭은 넘기지 않는다 */
function insideHorizontalScroller(el: Element | null): boolean {
  for (let node = el; node && node !== document.body; node = node.parentElement) {
    if (node.scrollWidth > node.clientWidth + 1) {
      const ox = getComputedStyle(node).overflowX;
      if (ox === "auto" || ox === "scroll") return true;
    }
  }
  return false;
}

/**
 * 아이폰: 화면을 좌우로 쓸어 아래 탭(원고·목록·3막 구조·설정)을 옮긴다.
 * 왼쪽으로 쓸면 다음 탭, 오른쪽으로 쓸면 앞 탭. 글을 쓰는 중(키보드), 시트·대화상자, 비트 끌기,
 * 글 고르기, 옆으로 스크롤되는 칸 안에서는 하지 않는다.
 */
export function usePhoneTabSwipe(enabled: boolean, onSwipe: (step: 1 | -1) => void) {
  const latest = useRef({ enabled, onSwipe });
  latest.current = { enabled, onSwipe };
  useEffect(() => {
    let start: { x: number; y: number; t: number } | null = null;
    const blocked = (target: EventTarget | null) => {
      const el = target instanceof Element ? target : null;
      if (!el) return true;
      if (el.closest(".phone-sheet-backdrop, .beat-bar, .beat-chip, .phone-elements, input, textarea, select")) return true;
      const dialog = el.closest(".dialog-backdrop, .guide-dialog-backdrop");
      if (dialog && !dialog.querySelector(".settings-mac")) return true;
      if (document.querySelector(".beat-drag-ghost, .dialog-backdrop:not(:has(.settings-mac)), .guide-dialog-backdrop, .phone-sheet-backdrop")) return true;
      return insideHorizontalScroller(el);
    };
    const onStart = (e: TouchEvent) => {
      start = null;
      if (!latest.current.enabled || e.touches.length !== 1 || blocked(e.target)) return;
      start = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: performance.now() };
    };
    const onEnd = (e: TouchEvent) => {
      const s = start;
      start = null;
      if (!s || !latest.current.enabled) return;
      const t = e.changedTouches[0];
      if (!t) return;
      const dx = t.clientX - s.x;
      const dy = t.clientY - s.y;
      if (performance.now() - s.t > TAB_SWIPE_MS) return;
      if (Math.abs(dx) < TAB_SWIPE_PX || Math.abs(dx) < Math.abs(dy) * 2) return;
      const sel = window.getSelection();
      if (sel && !sel.isCollapsed) return;
      latest.current.onSwipe(dx < 0 ? 1 : -1);
    };
    const onCancel = () => {
      start = null;
    };
    document.addEventListener("touchstart", onStart, { passive: true, capture: true });
    document.addEventListener("touchend", onEnd, { passive: true, capture: true });
    document.addEventListener("touchcancel", onCancel, { passive: true, capture: true });
    return () => {
      document.removeEventListener("touchstart", onStart, { capture: true });
      document.removeEventListener("touchend", onEnd, { capture: true });
      document.removeEventListener("touchcancel", onCancel, { capture: true });
    };
  }, []);
}

/** 끌어내리면 닫히는 기준: 이만큼(px) 내리거나, 빠르게 휙 내리면 */
const SWIPE_CLOSE_PX = 90;
const SWIPE_CLOSE_SPEED = 0.6; // px/ms

/**
 * 아이폰 아래 시트를 손가락으로 쓸어내려 닫기.
 * 시트 안 목록이 맨 위일 때만 끌리고(아니면 목록 스크롤), 기준을 넘기면 아래로 내려가며 닫힌다. 모자라면 제자리로.
 */
function useSwipeToClose(onClose: () => void) {
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const backdropRef = useRef<HTMLDivElement | null>(null);
  const start = useRef<{ y: number; t: number; dragging: boolean } | null>(null);
  const dy = useRef(0);

  const setOffset = (y: number, animate: boolean) => {
    const sheet = sheetRef.current;
    const backdrop = backdropRef.current;
    if (!sheet || !backdrop) return;
    const ease = animate ? "transform 0.26s cubic-bezier(0.2, 0.85, 0.25, 1)" : "none";
    sheet.style.transition = ease;
    sheet.style.transform = y > 0 ? `translateY(${y}px)` : "";
    const fade = Math.max(0, 1 - y / Math.max(1, sheet.offsetHeight));
    backdrop.style.transition = animate ? "background-color 0.26s" : "none";
    backdrop.style.backgroundColor = y > 0 ? `rgba(0, 0, 0, ${0.3 * fade})` : "";
  };

  const onTouchStart = (e: TouchEvent) => {
    const sheet = sheetRef.current;
    if (!sheet || e.touches.length !== 1) return;
    start.current = { y: e.touches[0].clientY, t: performance.now(), dragging: false };
    dy.current = 0;
  };

  const onTouchMove = (e: TouchEvent) => {
    const s = start.current;
    const sheet = sheetRef.current;
    if (!s || !sheet) return;
    const d = e.touches[0].clientY - s.y;
    if (!s.dragging) {
      // 목록이 맨 위이고 아래로 움직일 때만 시트를 끈다
      if (d <= 4 || sheet.scrollTop > 0) {
        if (d < -4 || sheet.scrollTop > 0) start.current = null;
        return;
      }
      s.dragging = true;
      s.y = e.touches[0].clientY;
      s.t = performance.now();
    }
    if (e.cancelable) e.preventDefault();
    dy.current = Math.max(0, e.touches[0].clientY - s.y);
    setOffset(dy.current, false);
  };

  const onTouchEnd = () => {
    const s = start.current;
    start.current = null;
    const sheet = sheetRef.current;
    if (!s?.dragging || !sheet) return;
    const speed = dy.current / Math.max(1, performance.now() - s.t);
    if (dy.current > SWIPE_CLOSE_PX || (dy.current > 20 && speed > SWIPE_CLOSE_SPEED)) {
      // 내려가는 모습은 여기서 그렸으니 닫을 때 한 번 더 내려가지 않게 (sheetMotion.ts)
      backdropRef.current?.classList.add("no-leave-motion");
      setOffset(sheet.offsetHeight + 40, true);
      window.setTimeout(onClose, 240);
    } else {
      setOffset(0, true);
    }
  };

  // 끄는 동안 목록이 튕기며 움직이지 않게 preventDefault를 쓸 수 있는(passive 아닌) 리스너로 단다
  const handlers = useRef({ onTouchStart, onTouchMove, onTouchEnd });
  handlers.current = { onTouchStart, onTouchMove, onTouchEnd };
  useEffect(() => {
    const sheet = sheetRef.current;
    if (!sheet) return;
    const startH = (e: TouchEvent) => handlers.current.onTouchStart(e);
    const moveH = (e: TouchEvent) => handlers.current.onTouchMove(e);
    const endH = () => handlers.current.onTouchEnd();
    sheet.addEventListener("touchstart", startH, { passive: true });
    sheet.addEventListener("touchmove", moveH, { passive: false });
    sheet.addEventListener("touchend", endH);
    sheet.addEventListener("touchcancel", endH);
    return () => {
      sheet.removeEventListener("touchstart", startH);
      sheet.removeEventListener("touchmove", moveH);
      sheet.removeEventListener("touchend", endH);
      sheet.removeEventListener("touchcancel", endH);
    };
  }, []);

  return { sheetRef, backdropRef };
}

/** 화면 키보드 윗부분이 창 아래에서 얼마나 올라와 있는지 (키보드가 없으면 0) */
export function useKeyboardInset(): number {
  const [inset, setInset] = useState(0);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    // 아이폰 웹뷰는 키보드가 뜨면 화면을 줄이지 않고 페이지 전체를 위로 민다.
    // 키보드 높이만큼 앱을 줄이고(App.tsx) 밀린 페이지는 맨 위로 되돌려서 위 막대가 늘 보이게 한다.
    const update = () => {
      const next = Math.max(0, Math.round(window.innerHeight - vv.height));
      setInset(next < 80 ? 0 : next);
      if (next >= 80 && (window.scrollY !== 0 || vv.offsetTop !== 0)) window.scrollTo(0, 0);
    };
    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
    };
  }, []);
  return inset;
}

/** 아이폰 키보드 위 요소 버튼 한 줄 (Tab·⌘1 대신) */
export function PhoneElementBar({ current, onPick }: { current: string; onPick: (style: LineStyle) => void }) {
  return (
    <div className="phone-elements" role="toolbar" aria-label="문장 요소">
      {LINE_STYLES.map((style) => (
        <button
          key={style}
          type="button"
          className={style === current ? "on" : ""}
          aria-pressed={style === current}
          // 눌러도 원고 커서·키보드가 그대로 있도록 포커스를 뺏지 않는다.
          onPointerDown={(e) => e.preventDefault()}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onPick(style)}
        >
          {STYLE_LABELS[style]}
        </button>
      ))}
    </div>
  );
}

/**
 * 아이패드·아이폰: 원고에서 글을 고르면 그 아래에 뜨는 작은 줄 (맥의 우클릭 "메모"·"글자 모양" 대신).
 * 원고를 꾹 누르면 iOS 기본(글 고르기·복사·붙이기)이 그대로 뜨고, 고른 글 아래에 이 줄이 함께 뜬다.
 */
const SELECTION_ACTIONS: Array<{ kind: string; label: string; need: "inline" | "block" | null; title: string }> = [
  { kind: "note", label: "+ 메모", need: null, title: "고른 글에 메모 달기" },
  { kind: "bold", label: "굵게", need: "inline", title: "굵게" },
  { kind: "italic", label: "기울임", need: "inline", title: "기울임" },
  { kind: "underline", label: "밑줄", need: "inline", title: "밑줄" },
  { kind: "center", label: "가운데", need: "block", title: "가운데 정렬 (액션 줄)" },
];

export function ScriptSelectionBar() {
  const [at, setAt] = useState<{ x: number; y: number; can: { inline: boolean; block: boolean } } | null>(null);
  useEffect(() => {
    let raf = 0;
    const update = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const host = document.querySelector<HTMLElement>("[data-script-editor] .cm-editor");
        const view = host ? EditorView.findFromDOM(host) : null;
        const sel = view?.state.selection.main;
        if (!view || !sel || sel.empty || !view.hasFocus) return setAt(null);
        // iOS의 오려두기·복사·붙이기 메뉴가 고른 글 바로 위·아래에 뜨므로, 이 줄은 화면 아래(요소 버튼 줄 바로 위)에 둔다
        const width = 300;
        const x = Math.max(8, (window.innerWidth - width) / 2);
        const below =
          document.querySelector<HTMLElement>(".phone-elements")?.getBoundingClientRect().top ??
          window.visualViewport?.height ??
          window.innerHeight;
        setAt({ x, y: below - 52, can: formatAvailability(view) });
      });
    };
    document.addEventListener("selectionchange", update);
    window.addEventListener("scroll", update, true);
    window.addEventListener("focusout", update);
    window.visualViewport?.addEventListener("resize", update);
    return () => {
      window.visualViewport?.removeEventListener("resize", update);
      cancelAnimationFrame(raf);
      document.removeEventListener("selectionchange", update);
      window.removeEventListener("scroll", update, true);
      window.removeEventListener("focusout", update);
    };
  }, []);
  if (!at) return null;
  const run = (kind: string) => {
    if (kind === "note") window.dispatchEvent(new CustomEvent("dropkick:add-note"));
    else window.dispatchEvent(new CustomEvent("dropkick:text-format", { detail: kind }));
  };
  return (
    <div className="script-selection-bar" style={{ left: at.x, top: at.y }} role="toolbar" aria-label="고른 글">
      {SELECTION_ACTIONS.map((a) => (
        <button
          key={a.kind}
          type="button"
          title={a.title}
          disabled={a.need ? !at.can[a.need] : false}
          // 손가락을 떼는 순간 실행한다 (iOS는 고른 글 근처의 탭을 글 고르기 손잡이가 가져가 click이 오지 않을 때가 있다).
          // 누를 때 기본 동작을 막아 원고의 선택·키보드가 그대로 남게 한다.
          onTouchStart={(e) => e.preventDefault()}
          onTouchEnd={(e) => {
            e.preventDefault();
            if (!e.currentTarget.disabled) run(a.kind);
          }}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => run(a.kind)}
        >
          {a.label}
        </button>
      ))}
    </div>
  );
}
