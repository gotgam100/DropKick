import { Fragment, Suspense, lazy, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { fromFountain } from "./fountain/fountain";
import { Editor, type EditorHandle, type EditorInfo } from "./editor/Editor";
import { markdownLineHint, type HintPart } from "./editor/markdownHints";
import { TextEditor, type TextEditorHandle } from "./editor/TextEditor";
import { LINE_STYLES, STYLE_LABELS, shortcutFor, styleLabel } from "./editor/styles";
import { markTipSeen, nextStylesFor, pendingTip, seenTips, type Tip } from "./editor/writingHints";
import { formatCombo, shortcutForEvent } from "./settings/appShortcuts";
import { useProject } from "./project/useProject";
import { findNode, findParent, folderNamed } from "./project/tree";
import { visibleDocsFor, visibleTreeFor } from "./project/scripts";
import { BLANK_SCRIPT_LINES, DOC_TYPE_LABELS, newId, type DocNode, type ProjectNode } from "./project/model";
import { DEFAULT_PRESETS, isDefaultPreset, loadPresets, savePresets, type DocPreset } from "./project/presets";
import {
  DEFAULT_SETTINGS,
  clearAllAppStorage,
  loadSettings,
  normalizeZoom,
  stepZoomPercent,
  ZOOM_STEPS,
  type ZoomPercent,
  saveSettings,
  type AppSettings,
} from "./settings/settings";
import { SettingsDialog, requestSettingsTab } from "./settings/SettingsDialog";
import { AboutDialog } from "./settings/AboutDialog";
import { ScreenplayGuideDialog, GUIDE_SEEN_KEY } from "./guide/ScreenplayGuideDialog";
import { characterKey, sceneAtLine, type ScriptAnalysis } from "./analysis/analyze";
import { TrashView } from "./panels/TrashView";
import { ProjectTree } from "./panels/ProjectTree";
import { PresetEditorView } from "./panels/PresetEditorView";
import { SfSymbolIcon } from "./panels/sfSymbols";
import { cloudFolder, deviceFolder, isInFolder, projectPathLabel } from "./project/projectFolder";
import { StructureBoardView } from "./structure/StructureBoardView";
import { ScriptSettingsDialog } from "./titlepage/ScriptSettingsDialog";
import { ImportQuestionDialog } from "./importer/ImportQuestionDialog";
import { ImportResultDialog } from "./importer/ImportResultDialog";
import { RenameCharacterDialog } from "./panels/RenameCharacterDialog";
import { OrphanSynopsisDialog } from "./editor/OrphanSynopsisDialog";
import { SidebarResizer, clampSidebar, loadSidebarWidth, saveSidebarWidth } from "./panels/SidebarResizer";
import { RevisionView, type Snapshot } from "./revisions/RevisionView";
import { NewRevisionDialog } from "./revisions/NewRevisionDialog";
import { ExportDialog } from "./export/ExportDialog";
import { NoteDialog } from "./editor/NoteDialog";
import { nextRevisionName, settingsDocs } from "./revisions/revisions";
import { useUpdater } from "./update/useUpdater";
import { UpdateDialog } from "./update/UpdateDialog";
import { StatsPanel } from "./panels/StatsPanel";
import { lineOfOffset } from "./editor/notes";
import {
  INITIAL_PANES,
  closePane,
  normalizePanes,
  openInFocused,
  paneShowing,
  clampRatio,
  parsePanes,
  revealScript,
  revealScriptBeside,
  sameTarget,
  scriptPane,
  serializePanes,
  secondForSplit,
  setSplit,
  toggleStatsPane,
  showInPane,
  swapPanes,
  type PaneIndex,
  type PaneState,
  type PaneTarget,
} from "./split/paneTargets";
import { countPlaces } from "./analysis/places";
import { PaneHeader } from "./split/PaneHeader";
import { SplitDivider } from "./split/SplitDivider";
import { useElementWidth } from "./split/useElementWidth";
import { ToolbarEditor } from "./toolbar/ToolbarEditor";
import { ToolbarOverflowMenu } from "./toolbar/ToolbarOverflowMenu";
import { ProjectFilesDialog } from "./mobile/ProjectFilesDialog";
import { ZoomPopover } from "./toolbar/ZoomPopover";
import { hiddenToolsOf, loadToolbar, normalizeToolbar, saveToolbar, visibleTools, type ToolEntry, type ToolId } from "./toolbar/toolbarTools";
import { DEVICE, IS_IPHONE, IS_TOUCH_DEVICE, floatingSidebarFor, readPhoneScriptView, writePhoneScriptView, type PhoneScriptView } from "./platform";
import {
  FileMenuButton,
  SettingsButton,
  PhoneElementBar,
  ScriptSelectionBar,
  PhoneMoreSheet,
  PhoneTabBar,
  PHONE_TAB_ORDER,
  usePhoneTabSwipe,
  type PhoneTabStop,
  PhoneTopBar,
  useKeyboardInset,
  type PhoneTab,
} from "./mobile/MobileChrome";
import "./App.css";
import "./panels/panels.css";

const numberFormat = new Intl.NumberFormat("ko-KR");

const EMPTY_ANALYSIS: ScriptAnalysis = {
  pages: 1,
  scenes: [],
  sections: [],
  characters: [],
  runtimeMinutes: 0,
  dialogueChars: 0,
  actionChars: 0,
};

// 패널을 열어 둔 상태는 이 컴퓨터에 기억한다.
function usePanelSetting(key: string, initial: boolean) {
  const [open, setOpen] = useState(() => {
    try {
      const saved = localStorage.getItem(key);
      return saved === null ? initial : saved === "1";
    } catch {
      return initial;
    }
  });
  const toggle = useCallback(() => {
    setOpen((value) => {
      try {
        localStorage.setItem(key, value ? "0" : "1");
      } catch {
        // 저장하지 못해도 동작에는 문제없다.
      }
      return !value;
    });
  }, [key]);
  return [open, toggle, setOpen] as const;
}

const PANES_KEY = "dropkick.panes";
/** 원고 용지 폭(8.5in)과 양옆 여백. 화면이 이보다 좁으면 용지를 줄여서 보여준다. */
const PAPER_FIT_WIDTH = 8.5 * 96 + 32;
/** 폭 맞춤에서 종이 말고 필요한 폭: 좌우 여백 32px + 세로 스크롤 막대 16px */
const FIT_EXTRA = 32 + 16;

function loadPaneState(): PaneState {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(PANES_KEY);
  } catch {
    // 읽지 못하면 처음 상태로 시작한다.
  }
  // 문서·수정고 id는 프로젝트마다 달라서 기억하지 않고, 원고·통계만 복원한다.
  return normalizePanes(parsePanes(raw), { docIds: new Set(), revisionIds: new Set(), mainScriptId: "" });
}

type PresetModalState = {
  initial: DocPreset | null;
  draft?: { name: string; body: string; icon?: string; docType?: "character" | "memo" };
};

/** 아이패드 미니: 사이드바를 원고 위에 띄우는 틀. 그 밖에는 사이드바를 그대로 둔다 */
function SidebarFrame({ floating, children }: { floating: boolean; children: ReactNode }) {
  return floating ? <div className="sidebar-float">{children}</div> : <>{children}</>;
}

/** 툴바 오른쪽의 아이콘 버튼 그림 */
function ToolbarIcon({
  kind,
}: {
  kind: "settings" | "focus" | "guide" | "split" | "stats" | "sidebar" | "template" | "pdf" | "structure" | "zoom" | "more" | "more-h";
}) {
  return (
    <svg
      className="toolbar-icon"
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {kind === "settings" && (
        <>
          <path d="M2 4.5h7M12 4.5h2M2 11.5h2M7 11.5h7" />
          <circle cx="10.5" cy="4.5" r="1.5" />
          <circle cx="5.5" cy="11.5" r="1.5" />
        </>
      )}
      {kind === "focus" && (
        <>
          <path d="M2 5.5V2h3.5M10.5 2H14v3.5M14 10.5V14h-3.5M5.5 14H2v-3.5" />
          <circle cx="8" cy="8" r="1.6" />
        </>
      )}
      {kind === "sidebar" && (
        <>
          <rect x="2" y="3" width="12" height="10" rx="1.5" />
          <path d="M6 3v10M3.6 5.5h1M3.6 7.5h1" />
        </>
      )}
      {kind === "split" && (
        <>
          <rect x="2" y="3" width="12" height="10" rx="1.5" />
          <path d="M8 3v10" />
        </>
      )}
      {kind === "template" && (
        <>
          <path d="M3.5 2h6l3 3v9h-9z" />
          <path d="M9.5 2v3h3M5.5 6h2M5.5 8.5h5M5.5 11h3.5" />
        </>
      )}
      {kind === "stats" && <path d="M2.5 13.5h11M4.5 11V8M8 11V4M11.5 11V6.5" />}
      {kind === "pdf" && (
        <>
          <path d="M3.5 2h6l3 3v9h-9z" />
          <path d="M9.5 2v3h3M8 6.5v5M5.8 9.5 8 11.7l2.2-2.2" />
        </>
      )}
      {kind === "structure" && (
        <>
          <rect x="2" y="3" width="12" height="10" rx="1.5" />
          <path d="M5.8 3v10M10.2 3v10" />
        </>
      )}
      {kind === "zoom" && (
        <>
          <circle cx="7" cy="7" r="4.5" />
          <path d="M10.3 10.3 14 14M5 7h4M7 5v4" />
        </>
      )}
      {kind === "more-h" && (
        <>
          <circle cx="3.2" cy="8" r="0.9" fill="currentColor" stroke="none" />
          <circle cx="8" cy="8" r="0.9" fill="currentColor" stroke="none" />
          <circle cx="12.8" cy="8" r="0.9" fill="currentColor" stroke="none" />
        </>
      )}
      {kind === "more" && (
        <>
          <circle cx="8" cy="3.2" r="0.9" fill="currentColor" stroke="none" />
          <circle cx="8" cy="8" r="0.9" fill="currentColor" stroke="none" />
          <circle cx="8" cy="12.8" r="0.9" fill="currentColor" stroke="none" />
        </>
      )}
      {/* 작성 가이드: 도움말 표시 (동그라미 안 ?) */}
      {kind === "guide" && (
        <>
          <circle cx="8" cy="8" r="6.2" />
          <path d="M6.2 6.3a1.9 1.9 0 0 1 3.6.6c0 1.3-1.8 1.6-1.8 2.7" />
          <circle cx="8" cy="11.6" r="0.55" fill="currentColor" stroke="none" />
        </>
      )}
    </svg>
  );
}


/** 푸터 왼쪽 도움말 한 줄: 키(기호)는 네모 안에, 설명은 옆에 (원고의 "⏎ 액션 · Tab 인물"과 같은 모양) */
/**
 * 헤더의 프로젝트 이름: 누르면 저장된 폴더를 열고, 맥은 마우스를 올리면·아이패드는 꾹 누르면
 * 프로젝트 경로 말풍선이 뜬다. (아이패드는 꾹 누른 뒤 손을 떼도 폴더를 열지 않는다)
 */
function PathCrumb({ label, path, onOpen }: { label: string; path: string; onOpen: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  const [tip, setTip] = useState<{ left: number; top: number } | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const longPressed = useRef(false);
  const show = () => {
    const r = ref.current?.getBoundingClientRect();
    if (r) setTip({ left: r.left, top: r.bottom + 6 });
  };
  const hide = () => {
    window.clearTimeout(timer.current);
    setTip(null);
  };
  useEffect(() => () => window.clearTimeout(timer.current), []);
  useEffect(() => {
    if (!tip || !IS_TOUCH_DEVICE) return;
    // 아이패드: 3초 뒤나 다른 곳을 누르면 닫힘
    const t = window.setTimeout(() => setTip(null), 3000);
    const close = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setTip(null);
    };
    document.addEventListener("pointerdown", close, true);
    return () => {
      window.clearTimeout(t);
      document.removeEventListener("pointerdown", close, true);
    };
  }, [tip]);
  const openHint = IS_TOUCH_DEVICE ? "누르면 파일 앱에서 열기" : "누르면 Finder에서 열기";
  return (
    <>
      <button
        ref={ref}
        type="button"
        className="titlebar-crumb"
        aria-label={`${label} (${path}) ${openHint}`}
        onMouseEnter={IS_TOUCH_DEVICE ? undefined : () => {
          window.clearTimeout(timer.current);
          timer.current = window.setTimeout(show, 350);
        }}
        onMouseLeave={IS_TOUCH_DEVICE ? undefined : hide}
        onPointerDown={IS_TOUCH_DEVICE ? () => {
          longPressed.current = false;
          window.clearTimeout(timer.current);
          timer.current = window.setTimeout(() => {
            longPressed.current = true;
            show();
          }, 450);
        } : undefined}
        onPointerUp={IS_TOUCH_DEVICE ? () => window.clearTimeout(timer.current) : undefined}
        onPointerCancel={IS_TOUCH_DEVICE ? () => window.clearTimeout(timer.current) : undefined}
        onContextMenu={IS_TOUCH_DEVICE ? (e) => e.preventDefault() : undefined}
        onClick={() => {
          if (longPressed.current) {
            longPressed.current = false;
            return;
          }
          hide();
          onOpen();
        }}
      >
        {label}
      </button>
      {tip && (
        <div className="path-tip" role="tooltip" style={{ left: tip.left, top: tip.top }}>
          <div className="path-tip-path">{path}</div>
          <div className="path-tip-hint">{openHint}</div>
        </div>
      )}
    </>
  );
}

function FooterHints({ parts }: { parts: HintPart[] }) {
  if (parts.length === 0) return null; // 설정 → 화면 "요소 도움말"을 끄면 숨김
  return (
    <>
      <span className="status-divider" aria-hidden="true" />
      <span className="status-next status-hints">
        {parts.map((part, i) => (
          <span key={i} className="status-hint">
            {part.key && <kbd>{part.key}</kbd>}
            {part.text}
          </span>
        ))}
      </span>
    </>
  );
}


/**
 * 하단 명대사: 맥에서만. 명대사 목록은 한국영상자료원 전시에서 옮긴 것이라 아이폰·아이패드(앱스토어)판에는 넣지 않는다.
 * iOS로 빌드하면(__IOS_BUILD__) 이 불러오기 자체가 빠져 목록이 앱에 들어가지 않고, 그 밖에는 맥에서만 불러온다.
 */
const FooterQuote = __IOS_BUILD__ ? null : lazy(() => import("./footer/FooterQuote").then((m) => ({ default: m.FooterQuote })));

function App() {
  const editorRef = useRef<EditorHandle>(null);
  const textRefs = [useRef<TextEditorHandle>(null), useRef<TextEditorHandle>(null)];
  const [paneState, setPaneState] = useState<PaneState>(loadPaneState);
  // 이벤트 안에서 바로 이어 쓸 수 있도록 최신 값을 따로 들고 있는다.
  const paneRef = useRef(paneState);
  // 화면을 나눴을 때 화면마다 따로 쓰는 화면 비율. 비어 있으면 전체 비율(settings.zoom)을 따른다.
  const [paneZoom, setPaneZoom] = useState<[ZoomPercent | null, ZoomPercent | null]>([null, null]);
  paneRef.current = paneState;
  // 프로젝트 쪽은 "글 편집기 하나"로 알고 있으므로, 지금 포커스가 있는 화면의 편집기로 연결해 준다.
  const textEditorRef = useRef<TextEditorHandle | null>(null);
  if (!textEditorRef.current) {
    const focused = () => textRefs[paneRef.current.focus].current;
    textEditorRef.current = {
      undo: () => focused()?.undo(),
      redo: () => focused()?.redo(),
      find: () => focused()?.find(),
      focus: () => focused()?.focus(),
    };
  }
  const panesAreaRef = useRef<HTMLDivElement>(null);
  const scriptPaneRef = useRef<HTMLDivElement>(null);
  const scriptPaneWidth = useElementWidth(scriptPaneRef);
  const [info, setInfo] = useState<EditorInfo>({
    lines: 0,
    chars: 0,
    characters: 0,
    scenes: 0,
    page: 1,
    pages: 1,
    line: 1,
    style: "action",
  });
  const [analysis, setAnalysis] = useState<ScriptAnalysis>(EMPTY_ANALYSIS);
  const [treeFilter, setTreeFilter] = useState("");
  const [editingTitlePage, setEditingTitlePage] = useState(false);
  const [renamingCharacter, setRenamingCharacter] = useState<string | null>(null);
  // 씬헤딩이 사라져 속할 씬이 없어진 요약: 앞 씬에 합칠지 묻는다
  const [orphanSynopsis, setOrphanSynopsis] = useState<{ texts: string[]; target: string } | null>(null);
  const [notice, setNotice] = useState<{ text: string; key: number } | null>(null);
  const [newRevisionOpen, setNewRevisionOpen] = useState(false);
  const [exportFormat, setExportFormat] = useState<"pdf" | "docx" | null>(null);
  /** 열려 있는 메모 창. id가 없으면 새 메모 */
  const [noteDialog, setNoteDialog] = useState<{
    id: string | null;
    from: number;
    to: number;
    quote: string;
    text: string;
    /** 메모를 붙인 글이 화면에서 차지하는 곳 */
    anchor: { top: number; bottom: number; left: number; right: number } | null;
  } | null>(null);
  const [presets, setPresets] = useState<DocPreset[]>(() => loadPresets());
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [aboutShake, setAboutShake] = useState(false);
  const [guideOpen, setGuideOpen] = useState(() => {
    return localStorage.getItem(GUIDE_SEEN_KEY) !== "true";
  });
  const [presetMenuPos, setPresetMenuPos] = useState<{ x: number; y: number } | null>(null);
  const [presetModal, setPresetModalState] = useState<PresetModalState | null>(null);
  // 양식 편집 화면은 열 때 포커스가 있던 화면을 덮는다.
  const presetPaneRef = useRef<PaneIndex>(0);
  const setPresetModal = useCallback((value: PresetModalState | null) => {
    if (value) presetPaneRef.current = paneRef.current.split ? paneRef.current.focus : 0;
    setPresetModalState(value);
  }, []);
  const [showSidebar, toggleSidebar, setShowSidebar] = usePanelSetting("dropkick.panel.scenes", true);

  // ---------- 아이패드·아이폰 (src/platform.ts). 맥에서는 아래 값이 모두 맥 그대로를 가리킨다 ----------
  const [windowWidth, setWindowWidth] = useState(() => window.innerWidth);
  useEffect(() => {
    if (!IS_TOUCH_DEVICE) return;
    const onResize = () => setWindowWidth(window.innerWidth);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  /** 아이패드 미니처럼 좁은 아이패드: 사이드바를 원고 옆에 붙이지 않고 버튼을 누를 때만 원고 위에 띄운다 */
  const floatingSidebar = floatingSidebarFor(DEVICE, windowWidth);
  /** 아이폰 "종이" 보기 비율: 종이(8.5in = 816px)를 화면 폭에 맞춘 값. 원고 종이 보기와 수정고 미리보기(mobile.css)가 같이 쓴다 */
  const phonePaperZoom = Math.min(1, (windowWidth - 16) / 816);
  useEffect(() => {
    if (IS_IPHONE) document.documentElement.style.setProperty("--phone-paper-zoom", String(phonePaperZoom));
  }, [phonePaperZoom]);
  const [floatOpen, setFloatOpen] = useState(false);
  /** 아이폰: 아래 탭 "목록"이면 사이드바를 화면 가득, 아니면 원고·문서·3막 구조·통계 */
  const [phoneList, setPhoneList] = useState(false);
  const [phoneView, setPhoneViewState] = useState<PhoneScriptView>(readPhoneScriptView);
  const setPhoneView = useCallback((v: PhoneScriptView) => {
    setPhoneViewState(v);
    writePhoneScriptView(v);
  }, []);
  const [phoneMoreOpen, setPhoneMoreOpen] = useState(false);
  const sidebarShown = IS_IPHONE ? phoneList : floatingSidebar ? floatOpen : showSidebar;
  const sidebarDocked = sidebarShown && !floatingSidebar && !IS_IPHONE;
  const toggleSidebarUi = useCallback(() => {
    if (floatingSidebar) setFloatOpen((v) => !v);
    else toggleSidebar();
  }, [floatingSidebar, toggleSidebar]);
  /** 띄운 사이드바·아이폰 목록에서 무엇을 고르면 닫는다 */
  const afterSidebarPick = useCallback(() => {
    setFloatOpen(false);
    setPhoneList(false);
  }, []);
  // 아이폰·아이패드에서 원고·문서를 고치는 중인지 (아이폰 "완료"·요소 버튼 줄)
  const [editingText, setEditingText] = useState(false);
  useEffect(() => {
    if (!IS_TOUCH_DEVICE) return;
    const check = () => {
      const el = document.activeElement as HTMLElement | null;
      setEditingText(Boolean(el && (el.isContentEditable || el.tagName === "TEXTAREA" || el.tagName === "INPUT")));
    };
    document.addEventListener("focusin", check);
    document.addEventListener("focusout", () => setTimeout(check, 0));
    return () => {
      document.removeEventListener("focusin", check);
    };
  }, []);
  const keyboardInset = useKeyboardInset();
  // 사이드바 폭: 경계선을 끌어 바꾸고 기억한다. 도구모음 칸과 같은 값(--sidebar-width)을 쓴다.
  const [sidebarWidth, setSidebarWidth] = useState(loadSidebarWidth);
  useEffect(() => {
    document.documentElement.style.setProperty("--sidebar-width", `${sidebarWidth}px`);
  }, [sidebarWidth]);
  // 창이 좁아지면 사이드바도 같이 줄인다
  useEffect(() => {
    const fit = () => setSidebarWidth((w) => clampSidebar(w, window.innerWidth));
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);
  const project = useProject(editorRef, textEditorRef, BLANK_SCRIPT_LINES);
  const scriptName = findNode(project.tree, project.mainScriptId)?.name ?? "스크립트";

  // ---------- 화면 나누기 ----------
  const { openDoc, openMainScript, mainScriptId } = project;
  // Fountain 보기: 원고 화면은 그대로 두고 줄마다 Fountain 기호를 겹쳐 보여 준다
  const [fountainOn, setFountainOn] = useState(false);
  const toggleFountain = () => {
    editorRef.current?.setFountainMode(!fountainOn);
    setFountainOn(!fountainOn);
  };
  // Markdown 보기: 일반 문서에서 마크다운 기호를 보여 줄지 (끄면 기호를 숨긴 최종 모양)
  const [markdownOn, setMarkdownOn] = useState(true);
  // 활성 스크립트에서 보이는 문서들 (공통 + 이 스크립트 전용). 스크립트 문서는 뺀다.
  const visibleTree = useMemo(() => visibleTreeFor(project.tree, mainScriptId).tree, [project.tree, mainScriptId]);
  const visibleDocs = useMemo(() => visibleDocsFor(project.tree, mainScriptId), [project.tree, mainScriptId]);
  const split = paneState.split;
  const focusedIndex: PaneIndex = split ? paneState.focus : 0;
  const presetPane: PaneIndex | null = presetModal ? (split ? presetPaneRef.current : 0) : null;
  /** 한 화면에 실제로 보이는 것 (양식 편집 화면이 덮고 있으면 그것) */
  type Shown = PaneTarget | { kind: "preset" };
  const shownIn = (index: PaneIndex): Shown => (presetPane === index ? { kind: "preset" } : paneState.panes[index]);
  const focusedShown = shownIn(focusedIndex);
  const focusedRevision =
    focusedShown.kind === "revision" ? project.revisions.find((r) => r.id === focusedShown.id) ?? null : null;
  const focusedDocNode =
    focusedShown.kind === "doc" ? (findNode(project.tree, focusedShown.id) as DocNode | null) : null;
  const isScript = focusedShown.kind === "script";

  // 요소 도움말: 요소를 처음 쓸 때 원고 오른쪽 위에 한 번만 작은 알림을 띄운다 (writingHints.ts)
  const [tip, setTip] = useState<Tip | null>(null);
  useEffect(() => {
    if (!isScript || !settings.showWritingHints) return;
    const next = pendingTip(info.style, seenTips());
    if (!next) return;
    markTipSeen(info.style);
    setTip(next);
  }, [info.style, isScript, settings.showWritingHints]);
  useEffect(() => {
    if (!tip) return;
    const timer = window.setTimeout(() => setTip(null), 12000);
    // 알림 밖 아무 곳이나 누르면 닫는다 (알림 안의 "알겠어요"는 그 버튼이 닫는다)
    const closeOutside = (e: PointerEvent) => {
      if (!(e.target instanceof Element) || !e.target.closest(".writing-tip")) setTip(null);
    };
    document.addEventListener("pointerdown", closeOutside, true);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("pointerdown", closeOutside, true);
    };
  }, [tip]);
  const isStructure = focusedDocNode?.type === "structure";
  const openRevision = focusedRevision;
  const scriptIndex = scriptPane(paneState);
  const scriptVisible = scriptIndex !== null;
  /** 이 화면의 화면 비율이 먹히는가: 원고와 글 문서만 (통계, 3막 구조, 수정고는 아니다) */
  const zoomableIn = (index: PaneIndex): boolean => {
    const shown = shownIn(index);
    if (shown.kind === "script") return true;
    if (shown.kind !== "doc") return false;
    const node = findNode(project.tree, shown.id) as DocNode | null;
    return !!node && node.type !== "structure";
  };
  // 화면을 나누면 원고 화면이 좁아지므로, 따로 고른 비율이 없으면 용지가 잘리지 않게 그 폭에 맞춰 줄여서 보여준다(폭 맞춤).
  // (세로 스크롤 막대 자리 16px은 빼고 맞춘다) 폭 맞춤은 70%~100%: 70%보다 좁으면 가로로 스크롤하고, 100%보다 크게 보려면 +를 누른다.
  // −/+를 눌러 직접 고르면 그 비율로 고정되고, 머리줄의 숫자(또는 ⌘0)를 누르면 다시 폭 맞춤 100%. (줄 바꿈은 용지 기준이라 페이지 계산은 그대로다)
  const fitPercent =
    split && scriptPaneWidth > 0
      ? Math.floor(Math.max(ZOOM_STEPS[0], Math.min(100, ((scriptPaneWidth - FIT_EXTRA) / (PAPER_FIT_WIDTH - 32)) * 100)))
      : settings.zoom;
  /** 원고 화면이 폭 맞춤으로 보이는 중인가 (나눴고, 따로 고른 비율이 없음) */
  const scriptFitted = split && scriptIndex !== null && paneZoom[scriptIndex] === null;
  /** 나눠 놓았으면 화면마다 따로, 아니면 전체 비율. 폭 맞춤 중인 원고 화면은 실제로 보이는 비율 */
  const zoomOf = (index: PaneIndex): number => {
    if (!split) return settings.zoom;
    if (index === scriptIndex && paneZoom[index] === null) return fitPercent;
    return paneZoom[index] ?? settings.zoom;
  };
  // 단축키와 메뉴가 항상 지금 상태를 보도록 매번 갱신해 둔다
  const zoomInfoRef = useRef({ split: false, focus: 0 as PaneIndex, zoomable: [false, false], zoom: [100, 100] as number[], scriptIndex: null as PaneIndex | null, ratio: 0.5 });
  zoomInfoRef.current = {
    split,
    scriptIndex,
    focus: focusedIndex,
    zoomable: [zoomableIn(0), zoomableIn(1)],
    zoom: [zoomOf(0), zoomOf(1)],
    ratio: paneState.ratio,
  };
  const showStats = paneShowing(paneState, { kind: "stats" }) !== null;
  // 푸터에 보이는 장소 수: "실내. 장소명"까지 같으면 같은 장소
  const placeCount = useMemo(() => countPlaces(analysis.scenes), [analysis.scenes]);

  // 보기 메뉴의 ✓(사이드바, 통계)를 지금 화면 상태에 맞춘다
  useEffect(() => {
    if (isTauri()) invoke("set_view_menu_checks", { sidebar: showSidebar, stats: showStats }).catch(() => {});
  }, [showSidebar, showStats]);

  const docTarget = useCallback(
    (id: string): PaneTarget => (id === mainScriptId ? { kind: "script" } : { kind: "doc", id }),
    [mainScriptId],
  );

  /** 화면 상태를 바꾸고, 포커스가 있는 화면이 문서면 프로젝트의 '열린 문서'도 맞춘다. */
  const applyPanes = useCallback(
    (next: PaneState) => {
      paneRef.current = next;
      setPaneState(next);
      const t = next.panes[next.split ? next.focus : 0];
      if (t.kind === "script") openMainScript();
      else if (t.kind === "doc") openDoc(t.id);
    },
    [openDoc, openMainScript],
  );

  /** 선택된 화면에 연다. 다른 화면이 이미 열고 있으면 두 화면의 내용을 서로 바꾼다 (선택은 그대로). */
  const openTarget = useCallback(
    (target: PaneTarget) => applyPanes(openInFocused(paneRef.current, target)),
    [applyPanes],
  );

  const focusPane = useCallback(
    (index: PaneIndex) => {
      const s = paneRef.current;
      if (!s.split || s.focus === index) return;
      applyPanes({ ...s, focus: index });
    },
    [applyPanes],
  );

  /** 화면 하나를 치운다: 나눠 놓았으면 그 화면을 닫고, 아니면 원고로 돌아간다. */
  const dismissPane = useCallback(
    (index: PaneIndex) => {
      const s = paneRef.current;
      applyPanes(s.split ? closePane(s, index) : showInPane(s, 0, { kind: "script" }));
    },
    [applyPanes],
  );

  const toggleSplit = useCallback(() => {
    const s = paneRef.current;
    if (s.split) return applyPanes(setSplit(s, false));
    // 화면 2에는 마지막으로 나눠 보던 화면을 다시 연다. 처음이거나 그것이 사라졌으면 원고 옆에 3막 구조 양식.
    const board = visibleDocs.find((d) => d.type === "structure");
    const canOpen = (t: PaneTarget): boolean => {
      if (t.kind === "doc") return visibleDocs.some((d) => d.id === t.id);
      if (t.kind === "revision") return project.revisions.some((r) => r.id === t.id);
      if (t.kind === "trash") return false;
      return true;
    };
    const fallback: PaneTarget | undefined = s.panes[0].kind === "script" && board ? { kind: "doc", id: board.id } : undefined;
    applyPanes(setSplit(s, true, secondForSplit(s, canOpen, fallback)));
  }, [applyPanes, visibleDocs, project.revisions]);

  // ---------- 집중 모드: 툴바, 사이드바, 통계를 숨기고 원고만 보여 준다 ----------
  const [focusMode, setFocusMode] = useState(false);
  const beforeFocusRef = useRef<{ sidebar: boolean; panes: PaneState } | null>(null);
  const toggleFocus = useCallback(() => {
    const saved = beforeFocusRef.current;
    if (saved) {
      beforeFocusRef.current = null;
      setShowSidebar(saved.sidebar);
      applyPanes(saved.panes);
      setFocusMode(false);
      return;
    }
    beforeFocusRef.current = { sidebar: showSidebar, panes: paneRef.current };
    setPresetModal(null);
    setPresetMenuPos(null);
    setShowSidebar(false);
    applyPanes({ ...INITIAL_PANES, ratio: paneRef.current.ratio });
    setFocusMode(true);
  }, [applyPanes, setPresetModal, setShowSidebar, showSidebar]);

  const toggleStats = useCallback(() => {
    applyPanes(toggleStatsPane(paneRef.current));
  }, [applyPanes]);

  const setRatio = useCallback((ratio: number) => setPaneState((s) => ({ ...s, ratio })), []);

  // 설정 기억
  useEffect(() => {
    try {
      localStorage.setItem(PANES_KEY, serializePanes(paneState));
    } catch {
      // 저장하지 못해도 동작에는 문제없다.
    }
  }, [paneState]);

  // 문서나 수정고가 사라지면 그 화면은 원고로 돌린다.
  useEffect(() => {
    // 활성 스크립트에서 보이지 않는 문서(다른 스크립트 전용)나 다른 스크립트의 수정고를 연 화면은 원고로 돌린다.
    const valid = {
      docIds: new Set(visibleDocs.map((d) => d.id)),
      revisionIds: new Set(project.revisions.map((r) => r.id)),
      mainScriptId,
      trashIds: new Set(project.trash.map((t) => t.node.id)),
    };
    setPaneState((s) => {
      const next = normalizePanes(s, valid);
      paneRef.current = next;
      return next;
    });
  }, [visibleDocs, project.revisions, mainScriptId, project.trash]);

  // 프로젝트 쪽에서 열린 문서가 바뀌면(새 문서 만들기 등) 선택된 화면에 보여준다.
  const activeDocId = project.activeDoc.id;
  const lastActiveDocId = useRef(activeDocId);
  useEffect(() => {
    if (lastActiveDocId.current === activeDocId) return;
    lastActiveDocId.current = activeDocId;
    const s = paneRef.current;
    const target = docTarget(activeDocId);
    const index = s.split ? s.focus : 0;
    if (sameTarget(s.panes[index], target)) return;
    // 선택된 화면에 연다 (다른 화면에 있으면 서로 바꾼다)
    const next = showInPane(s, index, target);
    paneRef.current = next;
    setPaneState(next);
  }, [activeDocId, docTarget]);

  const updateSettings = useCallback((next: AppSettings) => {
    setSettings(next);
    saveSettings(next);
  }, []);

  // 테마(시스템 / 라이트 / 다크) 즉시 반영
  useEffect(() => {
    if (settings.theme === "system") {
      delete document.documentElement.dataset.theme;
    } else {
      document.documentElement.dataset.theme = settings.theme;
    }
  }, [settings.theme]);

  const currentScene = useMemo(() => sceneAtLine(analysis.scenes, info.line), [analysis.scenes, info.line]);

  const treeRef = useRef(project.tree);
  treeRef.current = project.tree;

  // 씬을 누르면: 원고를 (가려져 있으면 띄워서) 그 씬으로 이동
  const pendingLineRef = useRef<number | null>(null);
  const goToLine = useCallback(
    (line: number) => {
      setPresetModal(null);
      const alreadyVisible = scriptPane(paneRef.current) !== null;
      // 원고 화면이 보인 다음 이동한다. (아래 useEffect)
      if (!alreadyVisible) pendingLineRef.current = line;
      applyPanes(
        revealScript(paneRef.current, (t) => t.kind === "doc" && findNode(treeRef.current, t.id)?.type === "structure"),
      );
      if (alreadyVisible) editorRef.current?.goToLine(line);
    },
    [applyPanes, setPresetModal],
  );

  /** 통계(`from` 화면)에서 씬을 눌렀을 때: 통계는 그대로 두고 다른 화면의 원고에서 그 줄로 간다 */
  const goToLineBeside = useCallback(
    (from: PaneIndex, line: number) => {
      setPresetModal(null);
      const alreadyVisible = scriptPane(paneRef.current) !== null;
      if (!alreadyVisible) pendingLineRef.current = line;
      applyPanes(revealScriptBeside(paneRef.current, from));
      if (alreadyVisible) editorRef.current?.goToLine(line);
    },
    [applyPanes, setPresetModal],
  );

  /** 사이드바에서 씬 요약을 만든다: 원고를 띄우고 그 씬헤딩 아래에 새 줄을 넣는다 */
  const addSynopsis = useCallback(
    (line: number) => {
      setPresetModal(null);
      applyPanes(
        revealScript(paneRef.current, (t) => t.kind === "doc" && findNode(treeRef.current, t.id)?.type === "structure"),
      );
      // 원고 화면이 보인 다음에 넣는다
      setTimeout(() => editorRef.current?.insertOutline("synopsis", line), 0);
    },
    [applyPanes, setPresetModal],
  );

  const findCharacter = useCallback(
    (name: string) => {
      setTreeFilter(name);
      setShowSidebar(true);
    },
    [setShowSidebar],
  );

  const handleOpenSettings = useCallback(() => {
    if (isTauri()) {
      invoke("open_auxiliary_window", { windowType: "settings" }).catch(() => {
        setSettingsOpen(true);
      });
    } else {
      setSettingsOpen(true);
    }
  }, []);

  const handleOpenGuide = useCallback(() => {
    if (isTauri()) {
      invoke("open_auxiliary_window", { windowType: "guide" }).catch(() => {
        setGuideOpen(true);
      });
    } else {
      setGuideOpen(true);
    }
  }, []);

  // 화면 비율을 한 단계씩 키우거나 줄인다. (70 → 80 → 90 → 100 → 120 → 150 → 200)
  // 화면을 나눈 상태에서는 index를 준 화면(없으면 선택된 화면)만 바뀌고, 다른 화면은 그대로다.
  const changeZoom = useCallback((direction: 1 | -1, absolute?: ZoomPercent, index?: PaneIndex) => {
    const info = zoomInfoRef.current;
    if (info.split) {
      const i = index ?? info.focus;
      if (!info.zoomable[i]) return;
      // 나눈 화면의 원고에서 "기본 크기"(가운데 숫자, ⌘0)는 폭 맞춤 100%로.
      // 원고 화면이 100% 종이보다 좁으면 경계선을 옮겨 넓힌다(다른 화면이 좁아짐, 25~75% 안에서).
      if (absolute === 100 && i === info.scriptIndex) {
        setPaneZoom((prev) => {
          const next: [ZoomPercent | null, ZoomPercent | null] = [prev[0], prev[1]];
          next[i] = null;
          return next;
        });
        const width = scriptPaneRef.current?.getBoundingClientRect().width ?? 0;
        const wanted = PAPER_FIT_WIDTH - 32 + FIT_EXTRA;
        let fits = true;
        if (width > 0 && width < wanted) {
          const share = i === 0 ? info.ratio : 1 - info.ratio;
          const nextShare = (share * wanted) / width + 0.002;
          const ratio = clampRatio(i === 0 ? nextShare : 1 - nextShare);
          // 25~75%에서 막히면 100%가 다 들어가지 않는다
          fits = (i === 0 ? ratio : 1 - ratio) >= nextShare - 0.001;
          setPaneState((s) => ({ ...s, ratio }));
        }
        setNotice({
          text: fits ? `화면 ${i + 1} 비율: 100%` : `화면 ${i + 1}: 창이 좁아서 들어가는 만큼만 넓혔어요`,
          key: Date.now(),
        });
        return;
      }
      const z = absolute ?? stepZoomPercent(info.zoom[i], direction);
      // 끝에 닿았거나 (폭 맞춤이 가장 작은 단계보다 작을 때 −처럼) 반대로 가면 그대로 둔다
      if (z === info.zoom[i] || (absolute === undefined && (z - info.zoom[i]) * direction < 0)) return;
      setPaneZoom((prev) => {
        const next: [ZoomPercent | null, ZoomPercent | null] = [prev[0], prev[1]];
        next[i] = z;
        return next;
      });
      setNotice({ text: `화면 ${i + 1} 비율: ${z}%`, key: Date.now() });
      return;
    }
    const current = loadSettings().zoom;
    const z = absolute ?? stepZoomPercent(current, direction);
    if (z === current) return;
    setSettings((prev) => {
      const next = { ...prev, zoom: z };
      saveSettings(next);
      return next;
    });
    setNotice({ text: `화면 비율: ${z}%`, key: Date.now() });
  }, []);
  const stepZoom = useCallback((direction: 1 | -1) => changeZoom(direction), [changeZoom]);

  // ⌘+ / ⌘- 로 화면 비율 조절
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
      const plus = e.key === "=" || e.key === "+" || e.code === "NumpadAdd";
      const minus = e.key === "-" || e.key === "_" || e.code === "NumpadSubtract";
      if (!plus && !minus) return;
      e.preventDefault();
      stepZoom(plus ? 1 : -1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [stepZoom]);

  // 스타일 메뉴에 단축키를 보여 준다. 설정이 바뀌면(다른 창 포함) 다시 보낸다.
  useEffect(() => {
    if (!isTauri()) return;
    const send = () => {
      const shortcuts = LINE_STYLES.map((style) => [style, loadSettings().styleShortcuts[style]]);
      invoke("set_style_menu_shortcuts", { shortcuts }).catch(() => {});
    };
    send();
    window.addEventListener("storage", send);
    return () => window.removeEventListener("storage", send);
  }, []);

  // 메뉴 처리 (사이드바, 통계, 설정, DropKick 정보, 화면 비율)
  useEffect(() => {
    if (!isTauri()) return;
    let unlisten: (() => void) | undefined;
    let disposed = false;
    listen<string>("menu", (event) => {
      const id = event.payload;
      if (id === "toggle_scenes") toggleSidebar();
      else if (id === "toggle_stats") toggleStats();
      else if (id === "toggle_focus") toggleFocus();
      else if (id === "open_settings") handleOpenSettings();
      else if (id === "about_dropkick") setAboutOpen(true);
      else if (id === "export_pdf") setExportFormat("pdf");
      else if (id === "export_docx") setExportFormat("docx");
      else if (id === "open_guide") handleOpenGuide();
      else if (id === "zoom:in") stepZoom(1);
      else if (id === "zoom:out") stepZoom(-1);
      else if (id.startsWith("zoom:")) changeZoom(1, normalizeZoom(id.slice("zoom:".length)));
    }).then((fn) => {
      if (disposed) fn();
      else unlisten = fn;
    });
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, [toggleSidebar, toggleStats, handleOpenSettings, handleOpenGuide, stepZoom, changeZoom]);

  // 메모: 우클릭 메뉴의 '메모'나 밑줄 친 글을 누르면 창을 연다.
  const openNote = useCallback((id: string) => {
    const note = editorRef.current?.getNotes().find((n) => n.id === id);
    if (note) {
      setNoteDialog({ id, from: note.from, to: note.to, quote: note.quote, text: note.text, anchor: editorRef.current?.rectOf(note.from, note.to) ?? null });
    }
  }, []);

  // 사이드바 '메모' 목록: 지금 편집기에 붙어 있는 메모를 글 순서대로 (글을 쓰는 중에도 맞게 매번 읽는다)
  const scriptNotes = (editorRef.current?.getNotes() ?? [])
    .slice()
    .sort((a, b) => a.from - b.from)
    .map(({ id, quote, text }) => ({ id, quote, text }));

  /** 메모 목록에서 메모를 누르면: 원고를 보이게 하고 그 글로 이동해 글을 골라 보여 준다. (창은 열지 않는다) */
  const goToNoteFromList = useCallback(
    (id: string) => {
      const note = editorRef.current?.getNotes().find((n) => n.id === id);
      if (!note) return;
      const lineTexts = editorRef.current?.getLines().map((l) => l.text) ?? [];
      goToLine(lineOfOffset(lineTexts, note.from));
      // 원고 화면이 보이고 줄 이동이 끝난 뒤에, 메모를 붙인 글을 고른다.
      setTimeout(() => editorRef.current?.selectNote(id), 120);
    },
    [goToLine],
  );

  useEffect(() => {
    const onAdd = () => {
      const picked = editorRef.current?.selection();
      if (picked) {
        setNoteDialog({ id: null, from: picked.from, to: picked.to, quote: picked.text, text: "", anchor: editorRef.current?.rectOf(picked.from, picked.to) ?? null });
      }
    };
    window.addEventListener("dropkick:add-note", onAdd);
    return () => window.removeEventListener("dropkick:add-note", onAdd);
  }, []);

  // 3막 구조·스크립트 설정 단축키가 부를 함수 (아래에서 정의되므로 ref로 넘긴다)
  const toolActionsRef = useRef<{ toggleStructure: () => void; scriptSettings: () => void }>({
    toggleStructure: () => {},
    scriptSettings: () => {},
  });

  // 앱 단축키 (사이드바, 통계, 화면 나누기, 3막 구조, 스크립트 설정, 집중 모드, 가이드). 설정에서 바꾼 값을 누를 때마다 읽는다.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const id = shortcutForEvent(e, loadSettings().appShortcuts);
      if (!id) return;
      e.preventDefault();
      if (id === "toggleFocus") toggleFocus();
      // 집중 모드에서는 화면을 바꾸는 단축키를 쓰지 않는다. (끄려면 집중 모드 단축키나 Esc)
      else if (focusMode) return;
      else if (id === "toggleSidebar") toggleSidebarUi();
      else if (id === "toggleStats") toggleStats();
      else if (id === "toggleSplit") toggleSplit();
      else if (id === "toggleStructure") toolActionsRef.current.toggleStructure();
      else if (id === "scriptSettings") toolActionsRef.current.scriptSettings();
      else handleOpenGuide();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [focusMode, handleOpenGuide, toggleFocus, toggleSidebarUi, toggleStats, toggleSplit]);

  // 집중 모드는 Esc로도 끝낸다. (찾기창·대화상자가 Esc를 먼저 쓰면 그쪽이 우선)
  useEffect(() => {
    if (!focusMode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (document.querySelector(".dialog-backdrop, .note-backdrop, .cm-panel")) return;
      toggleFocus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [focusMode, toggleFocus]);

  // 원고로 돌아오면 원고에 커서를 두고, 누른 씬이 있으면 그리로 이동한다.
  useEffect(() => {
    if (!scriptVisible) return;
    const line = pendingLineRef.current;
    pendingLineRef.current = null;
    const go = () => (line !== null ? editorRef.current?.goToLine(line) : editorRef.current?.focus());
    // 숨겨져 있던 원고가 다시 보이면 높이 계산이 한 박자 늦으므로, 조금 뒤에 한 번 더 맞춘다.
    const timers = [setTimeout(go, 0), setTimeout(go, 120)];
    return () => timers.forEach(clearTimeout);
  }, [scriptVisible]);

  // 개발용: 주소에 ?sample=short 또는 ?sample=long 을 붙이면 테스트 원고를 연다.
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const sample = new URLSearchParams(window.location.search).get("sample");
    const files: Record<string, () => Promise<{ default: string }>> = {
      short: () => import("../samples/short-5p.fountain?raw"),
      long: () => import("../samples/long-100p.fountain?raw"),
    };
    if (!sample || !files[sample]) return;
    files[sample]().then((m) => editorRef.current?.load(fromFountain(m.default).lines));
  }, []);

  // 자동 업데이트: 설치 전에 작업을 저장한다.
  const updater = useUpdater({
    prepare: project.prepareToClose,
    notify: (text) => setNotice(text ? { text, key: Date.now() } : null),
  });

  // 인물 설정 문서 ↔ 원고 속 인물 (문서 이름으로 연결)
  const characterDocs = useMemo(() => {
    const map = new Map<string, DocNode>();
    for (const doc of visibleDocs) {
      if (doc.type === "character" && !map.has(characterKey(doc.name))) map.set(characterKey(doc.name), doc);
    }
    return map;
  }, [visibleDocs]);

  const { addCharacterProfile } = project;
  const openProfile = useCallback(
    (name: string) => {
      const doc = characterDocs.get(characterKey(name));
      if (doc) openDoc(doc.id);
      else addCharacterProfile(name);
    },
    [addCharacterProfile, characterDocs, openDoc],
  );

  const applyCharacterRename = (oldName: string, newName: string, everywhere: boolean) => {
    const others = analysis.characters.map((c) => c.name);
    const result = editorRef.current?.renameCharacter(characterKey(oldName), newName, everywhere, others, true);
    const profile = characterDocs.get(characterKey(oldName));
    if (profile) project.rename(profile.id, newName);
    if (result) {
      setNotice({
        text: `"${oldName}" → "${newName}": 인물 줄 ${result.characterLines}곳${everywhere ? `, 씬헤딩·액션·대사 ${result.textHits}곳` : ""} 바꿈${IS_IPHONE ? "" : " (⌘Z로 되돌리기)"}`,
        key: Date.now(),
      });
    }
  };

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 3000);
    return () => clearTimeout(timer);
  }, [notice]);

  // 인물 설정 문서의 원고 속 정보 (인물 설정 문서가 아니면 undefined)
  const characterInfoOf = (doc: DocNode) =>
    doc.type === "character" ? analysis.characters.find((c) => c.name === characterKey(doc.name)) ?? null : undefined;

  // 트리 작업 알림은 2.5초 뒤 사라진다.
  const { treeUndo, dismissTreeUndo } = project;
  useEffect(() => {
    if (!treeUndo) return;
    const timer = setTimeout(dismissTreeUndo, 2500);
    return () => clearTimeout(timer);
  }, [treeUndo, dismissTreeUndo]);

  // 푸터 저장 상태 옆 구름: iCloud Drive › DropKick에 있는 프로젝트면 초록, 아니면 회색에 빗금
  const [cloudDir, setCloudDir] = useState("");
  const [deviceDir, setDeviceDir] = useState("");
  useEffect(() => {
    void cloudFolder().then(setCloudDir);
    if (IS_TOUCH_DEVICE) void deviceFolder().then(setDeviceDir).catch(() => {});
  }, [project.path]);
  const inCloud = isInFolder(project.path, cloudDir);

  const saveLabel = (() => {
    const { state, at } = project.saveStatus;
    if (state === "saving") return "저장 중…";
    if (state === "error") return "저장하지 못함";
    if (!project.path) return IS_IPHONE ? "아직 저장 안 함" : "아직 저장 안 함 (⌘S)";
    if (project.dirty) return "자동 저장 대기";
    if (at) return `저장됨 ${at.toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" })}`;
    return "저장됨";
  })();

  const revisionStats = () => ({ pages: analysis.pages, scenes: analysis.scenes.length, runtimeMinutes: analysis.runtimeMinutes });

  const currentSnapshot = useCallback(
    (): Snapshot => ({
      name: "지금 원고",
      lines: editorRef.current?.getLines() ?? [],
      docs: settingsDocs(visibleTree).map(({ doc, folders }) => ({
        doc: { id: doc.id, type: doc.type, name: doc.name, folders },
        text: project.docTexts.get(doc.id) ?? "",
      })),
      pages: analysis.pages,
      runtime: analysis.runtimeMinutes,
    }),
    [analysis.pages, analysis.runtimeMinutes, project.docTexts, visibleTree],
  );

  // 일반 문서 푸터 도움말: 커서가 있는 줄
  const [docLine, setDocLine] = useState("");
  const docHint = useMemo(() => markdownLineHint(docLine), [docLine]);
  const docChars = useMemo(() => project.activeText.replace(/\s/g, "").length, [project.activeText]);

  const updatePresets = useCallback((next: DocPreset[]) => {
    setPresets(next);
    savePresets(next);
  }, []);

  /** 양식 메뉴에서 양식을 눌렀을 때: 빈 문서가 열려 있으면 거기에 적용하고, 아니면 새 문서를 만든다. */
  const handleSelectPreset = useCallback(
    (preset: DocPreset) => {
      const wasPresetOpen = Boolean(presetModal);
      setPresetMenuPos(null);
      setPresetModal(null);
      if (focusedShown.kind === "doc" && !wasPresetOpen && project.activeText.trim() === "") {
        project.applyPresetToDoc(project.activeDoc.id, preset);
        return;
      }
      const targetFolder =
        preset.docType === "character"
          ? folderNamed(project.tree, "인물 설정") ?? folderNamed(project.tree, "인물")
          : preset.docType === "script"
            ? folderNamed(project.tree, "스크립트") ?? null
            : findParent(project.tree, project.activeDoc.id)?.id ?? folderNamed(project.tree, "메모");
      project.addDocWithPreset(targetFolder ?? null, preset);
      setShowSidebar(true);
    },
    [focusedShown.kind, presetModal, project, setPresetModal, setShowSidebar],
  );

  /** 3막 구조 보드를 선택된 화면에 연다 (나누지 않았으면 지금 화면을 바꾼다). */
  const showBoard = useCallback(
    (id: string) => applyPanes(openInFocused(paneRef.current, { kind: "doc", id })),
    [applyPanes],
  );

  /** 3막 구조 보드를 열기(이미 있으면 열고, 없으면 '개요' 폴더 안에 새로 만든다) */
  const handleOpenOrCreateStructure = useCallback(
    (forceNew = false) => {
      setPresetMenuPos(null);
      setPresetModal(null);
      if (!forceNew) {
        const existing = visibleDocs.find((d) => d.type === "structure");
        if (existing) {
          if (existing.name === "3막 구조" || existing.name === "3막 구조(세이브 더 캣)") {
            project.rename(existing.id, "3막 구조 양식");
          }
          showBoard(existing.id);
          return;
        }
      }
      const targetFolder = folderNamed(project.tree, "개요");
      const id = project.addDoc(targetFolder ?? null, "structure", "3막 구조 양식");
      showBoard(id);
      setShowSidebar(true);
    },
    [project, setPresetModal, setShowSidebar, showBoard, visibleDocs],
  );

  // ---------- 도구 막대 오른쪽 버튼: 끝의 ⋮로 켜고 끄고 순서를 바꾼다 (이 컴퓨터에 기억) ----------
  const [toolbarToolsRaw, setToolbarTools] = useState<ToolEntry[]>(loadToolbar);
  // 도구 종류가 바뀌어도(예: 작성 가이드를 왼쪽 고정으로 뺌) 예전 목록에 남은 것은 버린다
  const toolbarTools = useMemo(() => normalizeToolbar(toolbarToolsRaw), [toolbarToolsRaw]);
  // 요소 버튼을 원고 종이 가운데에 맞추려고, 원고 칸 오른쪽 스크롤 막대 폭을 재서 그 절반만큼 요소 버튼을 왼쪽으로 옮긴다
  const [deskScrollbar, setDeskScrollbar] = useState(0);
  useEffect(() => {
    const desk = document.querySelector(".workspace .desk") as HTMLElement | null;
    const w = desk && !split ? desk.offsetWidth - desk.clientWidth : 0;
    if (w !== deskScrollbar) setDeskScrollbar(w);
  });
  const [toolbarEditorAt, setToolbarEditorAt] = useState<{ right: number; top: number } | null>(null);
  const updateToolbarTools = useCallback((next: ToolEntry[]) => {
    const clean = normalizeToolbar(next);
    setToolbarTools(clean);
    saveToolbar(clean);
  }, []);
  const closeToolbarEditor = useCallback(() => setToolbarEditorAt(null), []);
  const [zoomPopAt, setZoomPopAt] = useState<{ center: number; top: number } | null>(null);
  const closeZoomPop = useCallback(() => setZoomPopAt(null), []);

  // 창이 좁아 가려진 도구: 도구 칸(.toolbar-right)은 줄바꿈 + overflow hidden이라 첫 줄 아래로 밀려난 버튼을 잰다.
  // 가려진 도구가 있으면 끝의 ⋮가 ⋯로 바뀌고, 누르면 가려진 도구 메뉴가 뜬다 (버튼 폭은 그대로라 배치가 흔들리지 않는다)
  const toolbarRightRef = useRef<HTMLDivElement>(null);
  const [hiddenTools, setHiddenTools] = useState<ToolId[]>([]);
  const [overflowAt, setOverflowAt] = useState<{ right: number; top: number } | null>(null);
  const closeOverflow = useCallback(() => setOverflowAt(null), []);
  const shownToolIds = visibleTools(toolbarTools).join(",");
  useLayoutEffect(() => {
    const box = toolbarRightRef.current;
    if (!box) return;
    const measure = () => {
      const more = box.querySelector<HTMLElement>(".toolbar-more-button");
      const tops = new Map<ToolId, number>();
      box.querySelectorAll<HTMLElement>("[data-tool]").forEach((el) => tops.set(el.dataset.tool as ToolId, el.offsetTop));
      const next = hiddenToolsOf(shownToolIds ? (shownToolIds.split(",") as ToolId[]) : [], tops, more?.offsetTop ?? 0);
      setHiddenTools((prev) => (prev.join(",") === next.join(",") ? prev : next));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, [shownToolIds]);
  useEffect(() => {
    if (hiddenTools.length === 0) setOverflowAt(null);
  }, [hiddenTools.length]);

  // 3막 구조 버튼: 누르면 3막 구조를 열고, 3막 구조가 보일 때 다시 누르면 가장 마지막에 보던 다른 화면으로 돌아간다.
  // (사이드바로 3막 구조를 열었을 때도 같게, 3막 구조·양식 편집이 아닌 화면을 늘 기억해 둔다)
  const lastNonStructureRef = useRef<PaneTarget>({ kind: "script" });
  useEffect(() => {
    if (focusedShown.kind === "preset" || isStructure) return;
    lastNonStructureRef.current = focusedShown;
  });
  const toggleStructure = () => {
    if (!isStructure) return handleOpenOrCreateStructure();
    const back = lastNonStructureRef.current;
    // 그 사이 지운 문서·수정고면 원고로
    const gone =
      (back.kind === "doc" && !findNode(project.tree, back.id)) ||
      (back.kind === "revision" && !project.revisions.some((r) => r.id === back.id));
    openTarget(gone ? { kind: "script" } : back);
  };

  /** 사이드바 스크립트 줄의 ⚙·우클릭: 그 스크립트로 바꾼 뒤 스크립트 설정 창을 연다 */
  const openScriptSettings = useCallback(
    (id: string) => {
      if (id !== project.mainScriptId) {
        setPresetModal(null);
        openDoc(id);
        openTarget({ kind: "script" });
      }
      setEditingTitlePage(true);
    },
    [project.mainScriptId, openDoc, openTarget],
  );

  toolActionsRef.current = { toggleStructure, scriptSettings: () => setEditingTitlePage(true) };

  // 아이폰은 한 화면만: 예전에 나눠 둔 화면은 닫는다.
  useEffect(() => {
    if (IS_IPHONE && paneState.split) applyPanes(setSplit(paneRef.current, false));
  }, [paneState.split, applyPanes]);

  // 아이패드·아이폰에 키보드를 붙였을 때 ⌘,로 설정 (맥은 메뉴 단축키가 한다)
  useEffect(() => {
    if (!IS_TOUCH_DEVICE) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey && !e.shiftKey && !e.altKey && !e.ctrlKey && e.key === ",") {
        e.preventDefault();
        handleOpenSettings();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [handleOpenSettings]);

  const toolButton = (id: ToolId, label: string, title: string, onClick: () => void, active = false) => (
    <button
      key={id}
      type="button"
      className={active ? "style-button icon-button active" : "style-button icon-button"}
      data-tool={id}
      aria-pressed={active}
      aria-label={label}
      title={title}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
    >
      <ToolbarIcon kind={id} />
    </button>
  );
  /** ⋯ 메뉴에서 가려진 도구를 눌렀을 때 (도구 막대 버튼과 같은 일). 화면 비율 칸은 ⋯ 아래에 연다 */
  const runHiddenTool = (id: ToolId) => {
    const anchor = overflowAt;
    setOverflowAt(null);
    switch (id) {
      case "split":
        return toggleSplit();
      case "stats":
        return toggleStats();
      case "pdf":
        return setExportFormat("pdf");
      case "structure":
        return toggleStructure();
      case "settings":
        return setEditingTitlePage(true);
      case "focus":
        return toggleFocus();
      case "zoom":
        if (anchor) setZoomPopAt({ center: anchor.right - 16, top: anchor.top });
        return;
    }
  };
  const toolActive = (id: ToolId) =>
    id === "split" ? split : id === "stats" ? showStats : id === "structure" ? isStructure : false;
  const renderTool = (id: ToolId) => {
    switch (id) {
      case "split":
        return toolButton(id, "화면 나누기", `화면 나누기 (${formatCombo(settings.appShortcuts.toggleSplit)})`, toggleSplit, split);
      case "stats":
        return toolButton(id, "통계", `통계 (${formatCombo(settings.appShortcuts.toggleStats)})`, toggleStats, showStats);
      case "pdf":
        return toolButton(id, "PDF 내보내기", "PDF 내보내기 (⌘P)", () => setExportFormat("pdf"));
      case "structure": {
        const keys = formatCombo(settings.appShortcuts.toggleStructure);
        return toolButton(id, "3막 구조", isStructure ? `3막 구조 닫기 · 앞 화면으로 (${keys})` : `3막 구조 (${keys})`, toggleStructure, isStructure);
      }
      case "settings":
        return toolButton(
          id,
          "스크립트 설정",
          `스크립트 설정: 표지, 씬 번호, 워터마크 (${formatCombo(settings.appShortcuts.scriptSettings)})`,
          () => setEditingTitlePage(true),
        );
      case "focus":
        return toolButton(id, "집중 모드", `집중 모드 (${formatCombo(settings.appShortcuts.toggleFocus)})`, toggleFocus);
      case "zoom":
        // 돋보기 버튼: 누르면 아래에 − 100% + 칸이 펼쳐진다 (선택된 화면의 비율)
        return (
          <button
            key={id}
            type="button"
            className={zoomPopAt ? "style-button icon-button toolbar-zoom-button active" : "style-button icon-button toolbar-zoom-button"}
            data-tool={id}
            aria-label="화면 비율"
            aria-expanded={Boolean(zoomPopAt)}
            title={`화면 비율 ${zoomOf(focusedIndex)}% (⌘+ / ⌘-, ⌘0 기본 크기)`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              if (zoomPopAt) return setZoomPopAt(null);
              const rect = e.currentTarget.getBoundingClientRect();
              setZoomPopAt({ center: rect.left + rect.width / 2, top: rect.bottom + 6 });
            }}
          >
            <ToolbarIcon kind="zoom" />
          </button>
        );
    }
  };

  // 상단 헤더 왼쪽 경로 표시: "프로젝트 이름 - 선택한 폴더 - 문서 이름". 칸마다 누르면 그리로 간다.
  type HeaderCrumb = { label: string; title?: string; path?: string; go?: () => void };
  const openTreeNode = useCallback(
    (node: ProjectNode) => {
      setPresetModal(null);
      if (node.type === "script") {
        if (node.id !== project.mainScriptId) openDoc(node.id);
        openTarget({ kind: "script" });
      } else if (node.type !== "folder" && node.type !== "divider") {
        openTarget(docTarget(node.id));
      }
    },
    [docTarget, openDoc, openTarget, project.mainScriptId, setPresetModal],
  );
  /** 폴더 안 맨 위 문서·스크립트 (안쪽 폴더까지, 구분선·다른 스크립트 전용은 건너뜀) */
  const firstOpenableIn = useCallback(
    (nodes: ProjectNode[]): ProjectNode | null => {
      for (const node of nodes) {
        if (node.type === "divider") continue;
        if (node.scriptId && node.scriptId !== project.mainScriptId) continue;
        if (node.type === "folder") {
          const inner = firstOpenableIn(node.children);
          if (inner) return inner;
          continue;
        }
        return node;
      }
      return null;
    },
    [project.mainScriptId],
  );
  const headerCrumbs = useMemo((): HeaderCrumb[] => {
    const projectCrumb: HeaderCrumb = project.path
      ? {
          label: project.title,
          // 말풍선에 경로를 보여 주므로 기본 title 대신 path
          path: projectPathLabel(project.path, cloudDir, deviceDir, "나의 iPad"),
          go: () => {
            invoke("reveal_in_finder", { path: project.path }).catch((e) =>
              setNotice({ text: String(e), key: Date.now() }),
            );
          },
        }
      : { label: project.title, title: "아직 저장하지 않았습니다" };
    if (presetModal && focusedShown.kind === "preset") {
      return [projectCrumb, { label: "양식" }, { label: presetModal.initial ? presetModal.initial.name : "새 양식 만들기" }];
    }
    if (openRevision) return [projectCrumb, { label: "수정고" }, { label: openRevision.name }];
    if (focusedShown.kind === "stats") return [projectCrumb, { label: "통계" }];
    const folders: HeaderCrumb[] = [];
    let curId: string | null = project.activeDoc.id;
    while (curId) {
      const parent = findParent(project.tree, curId);
      if (!parent) break;
      const first = firstOpenableIn(parent.children);
      folders.unshift({
        label: parent.name,
        title: first ? `폴더 맨 위 "${first.name}" 열기` : undefined,
        go: first ? () => openTreeNode(first) : undefined,
      });
      curId = parent.id;
    }
    const active = findNode(project.tree, project.activeDoc.id);
    return [
      projectCrumb,
      ...folders,
      { label: project.activeDoc.name, title: `"${project.activeDoc.name}" 열기`, go: active ? () => openTreeNode(active) : undefined },
    ];
  }, [
    firstOpenableIn,
    focusedShown.kind,
    openRevision,
    openTreeNode,
    presetModal,
    project.activeDoc.id,
    project.activeDoc.name,
    project.path,
    project.title,
    project.tree,
  ]);

  const handleFullResetApp = useCallback(async () => {
    const ok = await project.resetToInitialState();
    if (!ok) return;
    clearAllAppStorage();
    setSettings(DEFAULT_SETTINGS);
    setPresets(DEFAULT_PRESETS);
    setShowSidebar(true);
    applyPanes(INITIAL_PANES);
    setPresetModal(null);
    setSettingsOpen(false);
    setNotice({ text: "프로그램을 처음 상태로 초기화했습니다.", key: Date.now() });
  }, [applyPanes, project, setPresetModal, setShowSidebar]);

  // 보조 창(설정, 가이드 등)과의 이벤트 동기화.
  // 이벤트를 받을 때마다 최신 함수를 쓰도록 ref에 담아 두고, 구독은 한 번만 한다.
  const auxHandlersRef = useRef({ project, handleFullResetApp });
  auxHandlersRef.current = { project, handleFullResetApp };
  useEffect(() => {
    if (!isTauri()) return;
    let disposed = false;
    const unlistens: (() => void)[] = [];
    const keep = (pending: Promise<() => void>) =>
      pending.then((fn) => {
        if (disposed) fn();
        else unlistens.push(fn);
      });

    keep(
      listen<AppSettings>("settings-changed", (event) => {
        setSettings(event.payload);
      }),
    );
    keep(
      listen<{ title: string; fountainText: string }>("load-sample-project", async (event) => {
        const ok = await auxHandlersRef.current.project.newProjectWithScript(event.payload.title, event.payload.fountainText);
        if (ok) {
          setNotice({
            text: `예시 스크립트 "${event.payload.title}"(으)로 새 프로젝트를 시작했습니다.`,
            key: Date.now(),
          });
        }
      }),
    );
    keep(
      listen("app-reset", () => {
        auxHandlersRef.current.handleFullResetApp();
      }),
    );

    return () => {
      disposed = true;
      unlistens.forEach((fn) => fn());
    };
  }, []);

  const docZoomStyle = (index: PaneIndex) => {
    const z = zoomOf(index);
    return z !== 100 ? { zoom: z / 100 } : undefined;
  };
  // 원고 용지 비율 (나눴을 때 폭 맞춤은 위 fitPercent)
  const scriptZoom = zoomOf(scriptIndex ?? 0) / 100;
  // 아이폰 "종이" 보기: 종이(8.5in = 816px)를 화면 폭에 맞춰 줄인다. "폰 맞춤"은 CSS(mobile.css)가 종이 폭을 화면에 맞춘다.
  const scriptZoomStyle = IS_IPHONE
    ? phoneView === "paper"
      ? { zoom: phonePaperZoom }
      : undefined
    : scriptZoom !== 1
      ? { zoom: scriptZoom }
      : undefined;

  const paneStyle = (index: PaneIndex): CSSProperties =>
    split
      ? { order: index * 2, flex: `${index === 0 ? paneState.ratio : 1 - paneState.ratio} 1 0` }
      : { order: 0, flex: "1 1 0" };

  const renderHeader = (index: PaneIndex) => (
    <PaneHeader
      index={index}
      target={paneState.panes[index]}
      focused={focusedIndex === index}
      tree={project.tree}
      mainScriptId={mainScriptId}
      revisions={project.revisions}
      trashName={(() => {
        const t = paneState.panes[index];
        return t.kind === "trash" ? project.trash.find((item) => item.node.id === t.id)?.node.name : undefined;
      })()}
      zoom={zoomableIn(index) ? zoomOf(index) : undefined}
      zoomFitted={scriptFitted && index === scriptIndex}
      onZoom={(direction) => changeZoom(direction, undefined, index)}
      onZoomReset={() => changeZoom(1, 100, index)}
      onChange={(target) => {
        if (presetPane === index) setPresetModal(null);
        applyPanes(showInPane(paneRef.current, index, target));
      }}
      onSwap={() => applyPanes(swapPanes(paneRef.current))}
      onClose={() => dismissPane(index)}
    />
  );

  /** 원고가 아닌 화면의 내용 (원고는 위에서 항상 살려 둔다) */
  const renderContent = (index: PaneIndex, shown: Exclude<typeof focusedShown, { kind: "script" }>) => {
    if (shown.kind === "preset" && presetModal) {
      return (
        <PresetEditorView
          key={presetModal.initial?.id ?? "new"}
          initial={presetModal.initial}
          draft={presetModal.draft}
          canDelete={presets.length > 2 || (presetModal.initial ? !isDefaultPreset(presetModal.initial.id) : true)}
          onSave={(savedPreset) => {
            const exists = presets.some((p) => p.id === savedPreset.id);
            const next = exists
              ? presets.map((p) => (p.id === savedPreset.id ? savedPreset : p))
              : [...presets, savedPreset];
            updatePresets(next);
            setNotice({
              text: exists
                ? `"${savedPreset.name}" 양식을 저장했습니다.`
                : `"${savedPreset.name}" 양식을 추가했습니다.`,
              key: Date.now(),
            });
          }}
          onDelete={(id) => {
            const target = presets.find((p) => p.id === id);
            const next = presets.filter((p) => p.id !== id);
            updatePresets(next.length > 0 ? next : loadPresets());
            if (target) {
              setNotice({ text: `"${target.name}" 양식을 지웠습니다.`, key: Date.now() });
            }
          }}
          onClose={() => setPresetModal(null)}
        />
      );
    }
    if (shown.kind === "revision") {
      const meta = project.revisions.find((r) => r.id === shown.id);
      if (!meta) return null;
      return (
        <RevisionView
          meta={meta}
          revisions={project.revisions}
          load={project.loadRevision}
          current={currentSnapshot}
          onRestore={async () => {
            if (await project.restoreRevision(meta, revisionStats())) {
              dismissPane(index);
              setNotice({ text: `"${meta.name}"로 되돌렸습니다. 되돌리기 전 상태는 수정고에 보관했습니다.`, key: Date.now() });
            }
          }}
          onExportPdf={(script) => project.exportRevisionPdf(meta.name, script)}
          onDelete={async () => {
            if (await project.deleteRevision(meta)) dismissPane(index);
          }}
        />
      );
    }
    if (shown.kind === "trash") {
      const item = project.trash.find((t) => t.node.id === shown.id);
      return item ? <TrashView key={item.node.id} item={item} loadRevision={project.loadRevision} /> : null;
    }
    if (shown.kind === "stats") {
      return (
        <StatsPanel
          analysis={analysis}
          currentSceneLine={currentScene?.line ?? null}
          onSelectScene={(line) => goToLineBeside(index, line)}
          onSelectCharacter={findCharacter}
          hasProfile={(name) => characterDocs.has(characterKey(name))}
          onOpenProfile={openProfile}
          onRenameCharacter={setRenamingCharacter}
          chars={info.chars}
        />
      );
    }
    if (shown.kind !== "doc") return null;
    const doc = findNode(project.tree, shown.id) as DocNode | null;
    if (!doc) return null;
    const text = project.docTexts.get(doc.id) ?? "";
    if (doc.type === "structure") {
      return (
        <StructureBoardView
          text={text}
          scenes={analysis.scenes}
          sections={analysis.sections}
          totalPages={analysis.pages}
          runtimeMinutes={analysis.runtimeMinutes}
          onChange={(nextText) => project.setDocText(doc.id, nextText)}
          onSelectScene={goToLine}
        />
      );
    }
    const character = characterInfoOf(doc);
    return (
      <main className="text-desk">
        {character !== undefined && (
          <div className="character-info">
            {character ? (
              <>
                <span className="muted">원고에서</span>
                <span>
                  대사 <strong>{numberFormat.format(character.speeches)}</strong>회
                </span>
                <span>
                  <strong>{numberFormat.format(character.dialogueChars)}</strong>자
                </span>
                <span>
                  씬 <strong>{character.scenes}</strong>개
                </span>
                <span>
                  첫 등장 <strong>{character.firstScene}.</strong>
                </span>
                <button type="button" onClick={() => findCharacter(character.name)}>
                  등장 씬 찾기
                </button>
              </>
            ) : (
              <span className="muted">
                원고에 "{doc.name}"(이)라는 인물 이름이 아직 없습니다. 문서 이름을 원고의 인물 이름과 같게 하면 연결됩니다.
              </span>
            )}
          </div>
        )}
        <article className="text-page" style={docZoomStyle(index)}>
          <TextEditor
            ref={textRefs[index]}
            docId={doc.id}
            text={text}
            onChange={project.setDocText}
            showSymbols={markdownOn}
            onLine={(line) => {
              if (paneRef.current.focus === index || !paneRef.current.split) setDocLine(line);
            }}
          />
        </article>
      </main>
    );
  };

  /** 아이폰 아래 탭 고르기 (탭을 누르거나 옆으로 쓸어 넘길 때) */
  const pickPhoneTab = (tab: PhoneTab) => {
    setSettingsOpen(false);
    setPhoneList(tab === "list");
    if (tab === "script") openTarget({ kind: "script" });
    else if (tab === "stats") openTarget({ kind: "stats" });
    else if (tab === "structure" && !isStructure) handleOpenOrCreateStructure();
  };
  const phoneTabNow: PhoneTabStop = settingsOpen ? "settings" : phoneList ? "list" : isStructure ? "structure" : "script";
  usePhoneTabSwipe(IS_IPHONE && keyboardInset === 0, (step) => {
    const next = PHONE_TAB_ORDER[PHONE_TAB_ORDER.indexOf(phoneTabNow) + step];
    if (!next) return;
    if (next === "settings") handleOpenSettings();
    else pickPhoneTab(next);
  });

  return (
    <div
      className={`app${focusMode ? " focus-mode" : ""}${!settings.showSceneNumbers ? " hide-scene-numbers" : ""}${project.scriptSettings?.sceneNumbers !== "both" ? " scene-numbers-left" : ""}${!settings.highlightCurrentLine ? " hide-current-line" : ""}${!settings.showWritingHints ? " hide-writing-hints" : ""}${IS_IPHONE ? (phoneView === "fit" ? " phone-fit" : " phone-paper") : ""}${IS_IPHONE && phoneList ? " phone-list" : ""}${IS_IPHONE && keyboardInset > 0 ? " phone-keyboard" : ""}${tip && settings.showWritingHints ? " tip-open" : ""}`}
      style={IS_IPHONE && keyboardInset > 0 ? { height: `calc(100% - ${keyboardInset}px)` } : undefined}
    >
      <header className="titlebar" data-tauri-drag-region>
        <nav className="titlebar-path" aria-label="지금 보는 위치">
          {headerCrumbs.map((crumb, i) => (
            <Fragment key={i}>
              {i > 0 && <span className="titlebar-sep">/</span>}
              {crumb.path && crumb.go ? (
                <PathCrumb label={crumb.label} path={crumb.path} onOpen={crumb.go} />
              ) : crumb.go ? (
                <button type="button" className="titlebar-crumb" title={crumb.title} onClick={crumb.go}>
                  {crumb.label}
                </button>
              ) : (
                <span className="titlebar-crumb plain" title={crumb.title}>
                  {crumb.label}
                </span>
              )}
            </Fragment>
          ))}
        </nav>
        {project.dirty && <span className="doc-dirty">수정됨</span>}
        <button
          type="button"
          className="app-name"
          title="DropKick 정보"
          onClick={() => {
            setAboutShake(true);
            setAboutOpen(true);
          }}
        >
          DropKick!
        </button>
      </header>

      {/* 도구모음: 아래 사이드바 / 원고 / 통계와 같은 세 칸으로 나눈다. */}
      {!focusMode && (
      <nav
        className={`toolbar${sidebarDocked ? " with-sidebar" : ""}`}
        style={{ "--desk-scrollbar": `${deskScrollbar}px` } as CSSProperties}
        aria-label="도구모음"
      >
        <div className="toolbar-left">
          <button
            type="button"
            className={sidebarShown ? "style-button icon-button active" : "style-button icon-button"}
            aria-pressed={sidebarShown}
            aria-label="사이드바"
            title={`사이드바 (${formatCombo(settings.appShortcuts.toggleSidebar)})`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={toggleSidebarUi}
          >
            <ToolbarIcon kind="sidebar" />
          </button>
          {/* 아이패드: 메뉴 막대가 없어서 파일·내보내기·설정을 여기에 모은다 */}
          {IS_TOUCH_DEVICE && <SettingsButton />}
          {IS_TOUCH_DEVICE && <FileMenuButton />}
          <button
            type="button"
            className={presetMenuPos ? "style-button icon-button active" : "style-button icon-button"}
            aria-expanded={Boolean(presetMenuPos)}
            aria-label="문서 양식"
            title="문서 양식 (양식을 골라 새 문서 만들기)"
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              if (presetMenuPos) {
                setPresetMenuPos(null);
              } else {
                const rect = e.currentTarget.getBoundingClientRect();
                setPresetMenuPos({ x: rect.left, y: rect.bottom + 4 });
              }
            }}
          >
            <ToolbarIcon kind="template" />
          </button>
          {/* 작성 가이드: 도구 막대 편집과 상관없이 늘 여기 (원고가 아닌 화면에서도 열 수 있다) */}
          <button
            type="button"
            className="style-button icon-button"
            aria-label="시나리오 작성 가이드"
            title={`시나리오 작성 가이드 (${formatCombo(settings.appShortcuts.openGuide)})`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleOpenGuide}
          >
            <ToolbarIcon kind="guide" />
          </button>
        </div>

        {/* 가운데 요소 버튼은 오른쪽 도구 수와 상관없이 늘 원고 영역 가운데: 양쪽 같은 폭 칸 사이에 둔다.
            창이 좁아지면 요소 버튼은 남고 오른쪽 도구부터 가려진다 */}
        <div className="toolbar-main">
        <span className="toolbar-balance" aria-hidden="true" />
        <div className="toolbar-center" aria-label="문장 요소">
          {focusedShown.kind === "preset" && presetModal ? (
            <span className="stylebar-doc">
              양식 · {presetModal.initial ? `${presetModal.initial.name} 편집` : "새 양식 만들기"}
              <button type="button" className="style-button" onClick={() => setPresetModal(null)}>
                ← 돌아가기
              </button>
            </span>
          ) : openRevision ? (
            <span className="stylebar-doc">수정고 · {openRevision.name}</span>
          ) : focusedShown.kind === "stats" ? (
            <span className="stylebar-doc">통계</span>
          ) : isScript ? (
            LINE_STYLES.map((style) => (
              <button
                key={style}
                type="button"
                className={style === info.style ? "style-button active" : "style-button"}
                aria-pressed={style === info.style}
                title={`${STYLE_LABELS[style]} (${shortcutFor(style)})`}
                // 버튼을 눌러도 에디터 커서가 그대로 있도록 포커스를 뺏지 않는다.
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => editorRef.current?.setStyle(style)}
              >
                <span className="style-name">{STYLE_LABELS[style]}</span>
                <kbd>{shortcutFor(style)}</kbd>
              </button>
            ))
          ) : (
            <span className="stylebar-doc">{focusedDocNode?.name ?? ""}</span>
          )}
        </div>

        <div className="toolbar-right" ref={toolbarRightRef}>
          {/* 고른 도구만 고른 순서로, 끝에 ⋮ (도구 막대 편집, src/toolbar/toolbarTools.ts).
              칸이 오른쪽부터 채우는 row-reverse라 ⋮를 먼저, 도구는 거꾸로 넣는다 (App.css .toolbar-right) */}
          <button
            type="button"
            className={
              toolbarEditorAt || overflowAt ? "style-button icon-button toolbar-more-button active" : "style-button icon-button toolbar-more-button"
            }
            aria-label={hiddenTools.length > 0 ? "가려진 도구" : "도구 막대 편집"}
            aria-expanded={Boolean(toolbarEditorAt || overflowAt)}
            title={hiddenTools.length > 0 ? `가려진 도구 ${hiddenTools.length}개 · 도구 막대 편집` : "도구 막대 편집"}
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              if (toolbarEditorAt) return setToolbarEditorAt(null);
              if (overflowAt) return setOverflowAt(null);
              const rect = e.currentTarget.getBoundingClientRect();
              const at = { right: rect.right, top: rect.bottom + 6 };
              if (hiddenTools.length > 0) setOverflowAt(at);
              else setToolbarEditorAt(at);
            }}
          >
            <ToolbarIcon kind={hiddenTools.length > 0 ? "more-h" : "more"} />
          </button>
          {visibleTools(toolbarTools).map(renderTool).reverse()}
        </div>
        </div>
        {overflowAt && hiddenTools.length > 0 && (
          <ToolbarOverflowMenu
            tools={hiddenTools}
            activeOf={toolActive}
            anchor={overflowAt}
            icon={(id) => <ToolbarIcon kind={id} />}
            onPick={runHiddenTool}
            onEdit={() => {
              const at = overflowAt;
              setOverflowAt(null);
              setToolbarEditorAt(at);
            }}
            onClose={closeOverflow}
          />
        )}
        {toolbarEditorAt && (
          <ToolbarEditor
            entries={toolbarTools}
            anchor={toolbarEditorAt}
            onChange={updateToolbarTools}
            onClose={closeToolbarEditor}
            icon={(id) => <ToolbarIcon kind={id} />}
          />
        )}
        {zoomPopAt && (
          <ZoomPopover
            at={zoomPopAt}
            zoom={zoomOf(focusedIndex)}
            enabled={zoomableIn(focusedIndex)}
            onStep={(d) => changeZoom(d)}
            onReset={() => changeZoom(1, 100)}
            onClose={closeZoomPop}
          />
        )}
      </nav>
      )}

      {focusMode && (
        <button type="button" className="focus-exit" onClick={toggleFocus}>
          {/* 아이패드는 Esc 키가 없을 수 있어서 늘 보이는 버튼으로만 끝낸다(mobile.css) */}
          {IS_TOUCH_DEVICE ? "✕ 집중 모드 끝내기" : "집중 모드 끝내기 · Esc"}
        </button>
      )}

      {IS_IPHONE && (
        <PhoneTopBar
          title={
            phoneList
              ? project.title
              : isScript
                ? scriptName
                : focusedShown.kind === "stats"
                  ? "통계"
                  : focusedShown.kind === "revision"
                    ? `수정고 · ${openRevision?.name ?? ""}`
                    : (focusedDocNode?.name ?? "")
          }
          editing={editingText}
          onDone={() => (document.activeElement as HTMLElement | null)?.blur()}
          onMore={() => {
            (document.activeElement as HTMLElement | null)?.blur();
            setPhoneMoreOpen(true);
          }}
        />
      )}

      <div className="workspace">
        {sidebarShown && floatingSidebar && <div className="sidebar-float-backdrop" onPointerDown={() => setFloatOpen(false)} />}
        {sidebarShown && (
          <SidebarFrame floating={floatingSidebar}>
          <ProjectTree
            title={project.title}
            tree={project.tree}
            mainScriptId={project.mainScriptId}
            activeDocId={project.activeDoc.id}
            dirtyDocIds={project.dirtyDocIds}
            docTexts={project.docTexts}
            scenes={analysis.scenes}
            sections={analysis.sections}
            currentSceneLine={currentScene?.line ?? null}
            filter={treeFilter}
            onFilterChange={setTreeFilter}
            onOpenDoc={(id) => {
              afterSidebarPick();
              setPresetModal(null);
              // 다른 스크립트를 누르면 그 스크립트로 바꿔 연다.
              if (findNode(project.tree, id)?.type === "script") {
                openDoc(id);
                openTarget({ kind: "script" });
              } else {
                openTarget(docTarget(id));
              }
            }}
            onSelectScene={(line) => {
              afterSidebarPick();
              goToLine(line);
            }}
            onMoveScene={(fromLine, beforeLine) => editorRef.current?.moveScene(fromLine, beforeLine)}
            onAddSynopsis={addSynopsis}
            notes={scriptNotes}
            onOpenNote={(id) => {
              afterSidebarPick();
              goToNoteFromList(id);
            }}
            onAdd={(kind, parentId) => {
              setPresetModal(null);
              if (kind === "folder") return project.addFolder(parentId);
              if (kind === "script") return project.addScript(parentId);
              if (kind === "structure") return project.addDoc(parentId, "structure");
              return project.addDoc(parentId, kind === "character" ? "character" : "memo");
            }}
            presets={presets}
            onAddPreset={(preset, parentId) => {
              setPresetModal(null);
              return project.addDocWithPreset(parentId, preset);
            }}
            onCreatePreset={() => {
              setPresetModal({ initial: null });
            }}
            onRename={project.rename}
            onDuplicateScript={project.duplicateScript}
            onScriptSettings={openScriptSettings}
            onAddDivider={project.addDivider}
            onSetScope={project.setScope}
            onRemove={project.remove}
            onMove={project.move}
            onSetIcon={project.setIcon}
            revisions={project.revisions}
            openRevisionId={focusedRevision?.id ?? null}
            onOpenRevision={(id) => {
              afterSidebarPick();
              setPresetModal(null);
              openTarget({ kind: "revision", id });
            }}
            onDeleteRevision={async (id) => {
              const meta = project.revisions.find((r) => r.id === id);
              if (!meta || !(await project.deleteRevision(meta))) return;
              // 그 수정고를 보던 화면은 닫는다
              const s = paneRef.current;
              const at = s.panes.findIndex((p) => p.kind === "revision" && p.id === id);
              if (at >= 0) dismissPane(at as PaneIndex);
            }}
            onNewRevision={() => setNewRevisionOpen(true)}
            trash={project.trash}
            trashAutoEmptyDays={settings.trashAutoEmptyDays}
            onRestoreTrash={project.restoreFromTrash}
            openTrashId={focusedShown.kind === "trash" ? focusedShown.id : null}
            onOpenTrash={(id) => {
              afterSidebarPick();
              setPresetModal(null);
              openTarget({ kind: "trash", id });
            }}
            onEmptyTrash={project.emptyTrash}
          />
          </SidebarFrame>
        )}
        {sidebarDocked && <SidebarResizer width={sidebarWidth} onChange={setSidebarWidth} onCommit={saveSidebarWidth} />}

        <div className="panes" ref={panesAreaRef}>
          {/* 원고 에디터는 항상 살려 두고(되돌리기 기록, 분석 유지) 화면에 없을 때만 숨긴다. */}
          <div
            className={`pane${split && focusedIndex === scriptIndex ? " pane-focused" : ""}`}
            ref={scriptPaneRef}
            hidden={!scriptVisible || presetPane === scriptIndex}
            style={paneStyle(scriptIndex ?? 0)}
            onPointerDownCapture={() => scriptIndex !== null && focusPane(scriptIndex)}
          >
            {split && scriptIndex !== null && renderHeader(scriptIndex)}
            <div className="pane-body pane-body-script">
              {tip && settings.showWritingHints && (
                <div className="writing-tip" role="status">
                  <div className="writing-tip-body">
                    <strong>{tip.title}</strong>
                    <span>{tip.text}</span>
                    {tip.example && (
                      <span className="writing-tip-example">
                        예) <code>{tip.example}</code>
                      </span>
                    )}
                    <span className="writing-tip-keys">
                      줄 끝에서 <kbd>⏎</kbd> {tip.enter}
                      {!IS_IPHONE && (
                        <>
                          {" "}· <kbd>Tab</kbd> {tip.tab}
                        </>
                      )}
                    </span>
                  </div>
                  <button type="button" onClick={() => setTip(null)}>
                    알겠어요
                  </button>
                </div>
              )}
              <main className="desk">
                <article className="paper" style={scriptZoomStyle}>
                  <Editor
                    ref={editorRef}
                    initialLines={BLANK_SCRIPT_LINES}
                    onInfo={setInfo}
                    onDirtyChange={project.setScriptDirty}
                    onAnalysis={setAnalysis}
                    onNotesChange={project.setNotes}
                    onNoteOpen={openNote}
                    onOrphanSynopsis={setOrphanSynopsis}
                  />
                </article>
              </main>
            </div>
          </div>

          {([0, 1] as const).map((index) => {
            if (index === 1 && !split) return null;
            const shown = shownIn(index);
            if (shown.kind === "script") return null;
            return (
              <div
                key={`pane-${index}`}
                className={`pane${split && focusedIndex === index ? " pane-focused" : ""}`}
                style={paneStyle(index)}
                onPointerDownCapture={() => focusPane(index)}
              >
                {split && renderHeader(index)}
                <div className="pane-body">{renderContent(index, shown)}</div>
              </div>
            );
          })}

          {split && <SplitDivider ratio={paneState.ratio} containerRef={panesAreaRef} onChange={setRatio} style={{ order: 1 }} />}
        </div>
      </div>

      <footer className="statusbar">
        {FooterQuote && !IS_TOUCH_DEVICE && settings.showFooterQuotes && (
          <Suspense fallback={null}>
            <FooterQuote customQuotes={settings.customQuotes} />
          </Suspense>
        )}
        {isScript ? (
          <>
            <span className="status-style">{styleLabel(info.style)}</span>
            {settings.showWritingHints && <span className="status-divider" aria-hidden="true" />}
            {settings.showWritingHints && (
              <span className="status-next" title="줄 끝에서 ⏎를 누르면 다음 줄, Tab을 누르면 이 줄의 요소가 바뀝니다">
                <kbd>⏎</kbd> {styleLabel(nextStylesFor(info.style).enter)}
                <kbd>Tab</kbd> {styleLabel(nextStylesFor(info.style).tab)}
              </span>
            )}
            <span className="status-spacer" />
            <span className="status-counts">
              <span className="status-page">
                {numberFormat.format(info.page)} / {numberFormat.format(info.pages)}페이지
              </span>
              <span>씬 {numberFormat.format(info.scenes)}개</span>
              <span>장소 {numberFormat.format(placeCount)}개</span>
            </span>
            <span className="status-divider" aria-hidden="true" />
            <button
              type="button"
              className={`status-fountain${fountainOn ? " active" : ""}`}
              aria-pressed={fountainOn}
              aria-label="Fountain 보기"
              title={fountainOn ? "Fountain 보기 끄기" : "Fountain 규칙(. @ > # 등)을 원고에 겹쳐 보기"}
              onClick={toggleFountain}
            >
              Fountain
            </button>
          </>
        ) : focusedDocNode ? (
          <>
            {focusedDocNode.type === "structure" ? (
              <>
                <span className="status-style">3막 구조</span>
              </>
            ) : (
              <>
                <span className="status-style" title={DOC_TYPE_LABELS[focusedDocNode.type]}>
                  {docHint.label}
                </span>
                <FooterHints parts={settings.showWritingHints ? docHint.parts : []} />
              </>
            )}
            <span className="status-spacer" />
            {/* 3막 구조(.beats)는 파일이 데이터(JSON)라 글자 수가 뜻이 없어서 숨긴다 */}
            {focusedDocNode.type !== "structure" && <span>공백 제외 {numberFormat.format(docChars)}자</span>}
            {focusedDocNode.type !== "structure" && (
              <>
                <span className="status-divider" aria-hidden="true" />
                <button
                  type="button"
                  className={`status-fountain${markdownOn ? " active" : ""}`}
                  aria-pressed={markdownOn}
                  aria-label="Markdown 보기"
                  title={markdownOn ? "마크다운 기호(# ** - > 등)를 숨기고 완성된 모양으로 보기" : "마크다운 기호 보기"}
                  onClick={() => setMarkdownOn(!markdownOn)}
                >
                  Markdown
                </button>
              </>
            )}
          </>
        ) : (
          <>
            <span className="status-style">
              {focusedShown.kind === "stats" ? "통계" : focusedShown.kind === "revision" ? "수정고" : focusedShown.kind === "trash" ? "휴지통" : "양식"}
            </span>
            <span className="status-spacer" />
          </>
        )}
        <span className={`status-save status-save-${project.saveStatus.state}`} title="저장된 프로젝트는 입력을 멈추면 자동으로 저장됩니다.">
          {saveLabel}
        </span>
        <button
          type="button"
          className={`status-cloud${inCloud ? " on" : " off"}`}
          onClick={() => {
            requestSettingsTab("backup");
            handleOpenSettings();
          }}
          title={
            inCloud
              ? "iCloud에 연결된 프로젝트예요. 맥북·아이패드·아이폰에서 함께 열 수 있어요."
              : cloudDir
                ? "iCloud에 없는 프로젝트예요. iCloud › DropKick에 저장하면 다른 기기에서도 열 수 있어요."
                : "iCloud Drive를 쓸 수 없어요."
          }
          aria-label={inCloud ? "iCloud 연결됨" : "iCloud 연결 안 됨"}
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
            <path d="M7 18.5h10.5a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.6 9.2 4.7 4.7 0 0 0 7 18.5Z" />
            {!inCloud && <path d="M4 4l16 16" />}
          </svg>
        </button>
      </footer>

      {IS_IPHONE && keyboardInset === 0 && (
        <PhoneTabBar
          current={phoneList ? "list" : focusedShown.kind === "stats" ? "stats" : isStructure ? "structure" : "script"}
          settingsOpen={settingsOpen}
          onSettings={() => (settingsOpen ? setSettingsOpen(false) : handleOpenSettings())}
          onPick={pickPhoneTab}
        />
      )}
      {IS_IPHONE && isScript && !phoneList && editingText && keyboardInset > 0 && (
        <PhoneElementBar current={info.style} onPick={(style) => editorRef.current?.setStyle(style)} />
      )}
      {IS_TOUCH_DEVICE && isScript && <ScriptSelectionBar />}
      {IS_TOUCH_DEVICE && <ProjectFilesDialog />}
      {IS_IPHONE && phoneMoreOpen && (
        <PhoneMoreSheet
          view={phoneView}
          onViewChange={setPhoneView}
          onClose={() => setPhoneMoreOpen(false)}
          onScriptSettings={() => setEditingTitlePage(true)}
          onStats={() => {
            setPhoneList(false);
            openTarget({ kind: "stats" });
          }}
          onNewRevision={() => setNewRevisionOpen(true)}
          onGuide={handleOpenGuide}
        />
      )}

      {editingTitlePage && (
        <ScriptSettingsDialog
          scriptName={scriptName}
          titlePage={project.titlePage}
          settings={project.scriptSettings}
          onSave={(titlePage, settings) => {
            project.setTitlePage(titlePage);
            project.setScriptSettings(settings);
          }}
          onClose={() => {
            setEditingTitlePage(false);
            editorRef.current?.focus();
          }}
        />
      )}

      {project.importAsk && <ImportQuestionDialog questions={project.importAsk.questions} onAnswer={project.answerImport} />}

      {project.importResult && <ImportResultDialog result={project.importResult} onClose={project.dismissImportResult} />}

      {orphanSynopsis && (
        <OrphanSynopsisDialog
          texts={orphanSynopsis.texts}
          target={orphanSynopsis.target}
          onMerge={() => {
            editorRef.current?.resolveOrphans("merge");
            setOrphanSynopsis(null);
          }}
          onKeep={() => {
            editorRef.current?.resolveOrphans("keep");
            setOrphanSynopsis(null);
          }}
          onUndo={() => {
            editorRef.current?.resolveOrphans("undo");
            setOrphanSynopsis(null);
          }}
        />
      )}

      {renamingCharacter && (
        <RenameCharacterDialog
          name={renamingCharacter}
          hasProfile={characterDocs.has(characterKey(renamingCharacter))}
          preview={(newName, everywhere) =>
            editorRef.current?.renameCharacter(
              characterKey(renamingCharacter),
              newName,
              everywhere,
              analysis.characters.map((c) => c.name),
              false,
            ) ?? { characterLines: 0, textHits: 0 }
          }
          onApply={(newName, everywhere) => applyCharacterRename(renamingCharacter, newName, everywhere)}
          onClose={() => setRenamingCharacter(null)}
        />
      )}

      {presetMenuPos &&
        createPortal(
          <div className="icon-popover-backdrop" onMouseDown={() => setPresetMenuPos(null)}>
            <div
              className="tree-menu preset-menu"
              role="menu"
              aria-label="양식 메뉴"
              style={{ left: presetMenuPos.x, top: presetMenuPos.y }}
              onMouseDown={(e) => e.stopPropagation()}
            >
              <div className="preset-menu-section-label">기본 양식</div>
              <div className="preset-menu-row">
                <button
                  type="button"
                  role="menuitem"
                  className="preset-menu-main"
                  onClick={() => handleOpenOrCreateStructure(true)}
                >
                  <span className="tree-icon">
                    <SfSymbolIcon type="structure" />
                  </span>
                  <span>3막 구조 양식</span>
                </button>
              </div>
              {presets
                .filter((p) => isDefaultPreset(p.id))
                .map((preset) => (
                  <div key={preset.id} className="preset-menu-row">
                    <button
                      type="button"
                      role="menuitem"
                      className="preset-menu-main"
                      onClick={() => handleSelectPreset(preset)}
                    >
                      <span className="tree-icon">
                        <SfSymbolIcon type={preset.docType} icon={preset.icon} />
                      </span>
                      <span>{preset.name}</span>
                    </button>
                  </div>
                ))}

              {presets.some((p) => !isDefaultPreset(p.id)) && (
                <>
                  <hr />
                  <div className="preset-menu-section-label">추가한 양식</div>
                  <div className="preset-custom-scroll">
                    {presets
                      .filter((p) => !isDefaultPreset(p.id))
                      .map((preset) => (
                        <div key={preset.id} className="preset-menu-row">
                          <button
                            type="button"
                            role="menuitem"
                            className="preset-menu-main"
                            onClick={() => handleSelectPreset(preset)}
                          >
                            <span className="tree-icon">
                              <SfSymbolIcon type={preset.docType} icon={preset.icon} />
                            </span>
                            <span>{preset.name}</span>
                          </button>
                          <button
                            type="button"
                            className="preset-menu-edit"
                            title={`"${preset.name}" 양식 편집`}
                            onClick={() => {
                              setPresetMenuPos(null);
                              setPresetModal({ initial: preset });
                            }}
                          >
                            편집
                          </button>
                        </div>
                      ))}
                  </div>
                </>
              )}
              <hr />
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setPresetMenuPos(null);
                  setPresetModal({ initial: null });
                }}
              >
                + 새 양식 만들기…
              </button>
              {focusedDocNode && !isStructure && project.activeText.trim() !== "" && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setPresetMenuPos(null);
                    setPresetModal({
                      initial: null,
                      draft: {
                        name: project.activeDoc.name,
                        body: project.activeText,
                        icon: project.activeDoc.icon,
                        docType: project.activeDoc.type === "character" ? "character" : "memo",
                      },
                    });
                  }}
                >
                  지금 문서를 양식으로 저장…
                </button>
              )}
            </div>
          </div>,
          document.body,
        )}

      {noteDialog && (
        <NoteDialog
          quote={noteDialog.quote}
          anchor={noteDialog.anchor}
          initialText={noteDialog.text}
          isNew={noteDialog.id === null}
          onClose={() => {
            setNoteDialog(null);
            editorRef.current?.focus();
          }}
          onSave={(text) =>
            editorRef.current?.saveNote({
              id: noteDialog.id ?? newId("note"),
              from: noteDialog.from,
              to: noteDialog.to,
              quote: noteDialog.quote,
              text,
            })
          }
          onDelete={() => noteDialog.id && editorRef.current?.removeNote(noteDialog.id)}
        />
      )}

      {exportFormat && (
        <ExportDialog
          format={exportFormat}
          scriptName={scriptName}
          docs={visibleDocs}
          onExport={(script, docIds, reveal) =>
            project.exportBundle(exportFormat, { script, docIds, reveal })
          }
          onClose={() => setExportFormat(null)}
        />
      )}

      {updater.offer && (
        <UpdateDialog
          version={updater.offer.version}
          currentVersion={updater.offer.currentVersion}
          notes={updater.offer.notes}
          progress={updater.progress}
          onInstall={() => void updater.install()}
          onLater={updater.later}
        />
      )}

      {newRevisionOpen && (
        <NewRevisionDialog
          defaultName={nextRevisionName(project.revisions)}
          onClose={() => setNewRevisionOpen(false)}
          onCreate={async (name, note) => {
            const meta = await project.createRevision(name, note, revisionStats());
            if (meta) setNotice({ text: `"${meta.name}"(으)로 보관했습니다. 사이드바 아래 수정고에서 볼 수 있습니다.`, key: Date.now() });
          }}
        />
      )}

      {settingsOpen && (
        <SettingsDialog
          settings={settings}
          onChangeSettings={updateSettings}
          onFullResetApp={handleFullResetApp}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {aboutOpen && (
        <AboutDialog
          shake={aboutShake}
          onClose={() => {
            setAboutOpen(false);
            setAboutShake(false);
          }}
        />
      )}

      {guideOpen && (
        <ScreenplayGuideDialog
          onClose={() => setGuideOpen(false)}
          onLoadSampleProject={async (title, fountainText) => {
            const ok = await project.newProjectWithScript(title, fountainText);
            if (ok) {
              setNotice({ text: `예시 스크립트 "${title}"(으)로 새 프로젝트를 시작했습니다.`, key: Date.now() });
            }
          }}
        />
      )}

      {notice && (
        <div className="toast" role="status" key={notice.key}>
          <span>{notice.text}</span>
          <button type="button" className="toast-close" aria-label="닫기" onClick={() => setNotice(null)}>
            ×
          </button>
        </div>
      )}

      {treeUndo && !notice && (
        <div className="toast" role="status" key={treeUndo.key}>
          <span>{treeUndo.label}</span>
          <button type="button" onClick={project.undoTree}>
            되돌리기
          </button>
          <button type="button" className="toast-close" aria-label="닫기" onClick={dismissTreeUndo}>
            ×
          </button>
        </div>
      )}
    </div>
  );
}

export default App;
