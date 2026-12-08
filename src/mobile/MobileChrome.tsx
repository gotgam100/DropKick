/**
 * 아이패드·아이폰 전용 화면 부품. 맥에서는 쓰지 않는다 (맥은 메뉴 막대가 있다).
 *
 * - FileMenuButton: 아이패드 도구 막대 왼쪽 톱니 버튼 (새 프로젝트·열기·저장·가져오기·PDF·Word·설정)
 * - PhoneTopBar / PhoneTabBar / PhoneMoreSheet / PhoneElementBar: 아이폰 한 화면 배치
 *
 * 메뉴 명령은 맥 메뉴와 같은 "menu" 이벤트로 보내서, 처리하는 코드(useProject.ts, App.tsx)를 그대로 쓴다.
 */
import { useEffect, useState, type ReactNode } from "react";
import { emit } from "@tauri-apps/api/event";
import { isTauri } from "@tauri-apps/api/core";
import { LINE_STYLES, STYLE_LABELS, type LineStyle } from "../editor/styles";
import type { PhoneScriptView } from "../platform";
import "./mobile.css";

/** 맥 메뉴 항목과 같은 이름(lib.rs build_menu)으로 보낸다 */
export function runMenuCommand(id: string) {
  if (isTauri()) void emit("menu", id);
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
  { id: "open_settings", label: "설정…" },
  { id: "about_dropkick", label: "DropKick 정보" },
];

export function FileMenuButton() {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  return (
    <>
      <button
        type="button"
        className={`style-button icon-button${at ? " active" : ""}`}
        title="파일·설정"
        aria-label="파일·설정"
        aria-expanded={Boolean(at)}
        onMouseDown={(e) => e.preventDefault()}
        onClick={(e) => {
          if (at) return setAt(null);
          const rect = e.currentTarget.getBoundingClientRect();
          setAt({ x: rect.left, y: rect.bottom + 6 });
        }}
      >
        <svg className="toolbar-icon" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" aria-hidden="true">
          <path d="M12.39 6.64 L14.31 6.92 L14.31 9.08 L12.39 9.36 L12.07 10.15 L13.23 11.69 L11.69 13.23 L10.15 12.07 L9.36 12.39 L9.08 14.31 L6.92 14.31 L6.64 12.39 L5.85 12.07 L4.31 13.23 L2.77 11.69 L3.93 10.15 L3.61 9.36 L1.69 9.08 L1.69 6.92 L3.61 6.64 L3.93 5.85 L2.77 4.31 L4.31 2.77 L5.85 3.93 L6.64 3.61 L6.92 1.69 L9.08 1.69 L9.36 3.61 L10.15 3.93 L11.69 2.77 L13.23 4.31 L12.07 5.85Z" />
          <circle cx="8" cy="8" r="2" />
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
                    runMenuCommand(item.id);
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

const TAB_ICONS: Record<PhoneTab, ReactNode> = {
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
  stats: <path d="M5 19V11M10 19V6M15 19v-9M20 19H4" />,
};

const TAB_LABELS: Record<PhoneTab, string> = { script: "원고", list: "목록", structure: "3막 구조", stats: "통계" };

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}

export function PhoneTabBar({ current, onPick }: { current: PhoneTab; onPick: (tab: PhoneTab) => void }) {
  return (
    <nav className="phone-tabs" aria-label="화면">
      {(Object.keys(TAB_LABELS) as PhoneTab[]).map((tab) => (
        <button key={tab} type="button" className={tab === current ? "on" : ""} aria-current={tab === current} onClick={() => onPick(tab)}>
          <Icon>{TAB_ICONS[tab]}</Icon>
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
  onNewRevision,
  onGuide,
}: {
  view: PhoneScriptView;
  onViewChange: (view: PhoneScriptView) => void;
  onClose: () => void;
  onScriptSettings: () => void;
  onNewRevision: () => void;
  onGuide: () => void;
}) {
  const pick = (fn: () => void) => () => {
    onClose();
    fn();
  };
  return (
    <div className="phone-sheet-backdrop" onClick={onClose}>
      <div className="phone-sheet" role="dialog" aria-label="더보기" onClick={(e) => e.stopPropagation()}>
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
          <button type="button" onClick={pick(() => runMenuCommand("export_pdf"))}>PDF로 내보내기</button>
          <button type="button" onClick={pick(() => runMenuCommand("export_docx"))}>Word로 내보내기</button>
        </div>
        <div className="phone-sheet-group">
          <button type="button" onClick={pick(onNewRevision)}>수정고로 보관</button>
          <button type="button" onClick={pick(onScriptSettings)}>스크립트 설정</button>
          <button type="button" onClick={pick(onGuide)}>작성 가이드</button>
          <button type="button" onClick={pick(() => runMenuCommand("open_settings"))}>설정</button>
        </div>
        <div className="phone-sheet-group">
          <button type="button" onClick={pick(() => runMenuCommand("new_project"))}>새 프로젝트</button>
          <button type="button" onClick={pick(() => runMenuCommand("open"))}>프로젝트 열기</button>
          <button type="button" onClick={pick(() => runMenuCommand("save"))}>저장</button>
        </div>
      </div>
    </div>
  );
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
