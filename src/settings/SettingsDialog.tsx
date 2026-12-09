import { useEffect, useRef, useState } from "react";
import type { TrashAutoEmptyDays } from "../project/trash";
import { limitCustomQuotes } from "../footer/customQuotes";
import { automaticProjectFolder, cloudFolder, DEVICE_FOLDER_SETTING, folderLabel, isOldDefault } from "../project/projectFolder";
import packageMenuImage from "./images/package-menu.png";
import packageFilesImage from "./images/package-files.png";
import { Group, Info, Popup, Row, SettingsIcon, Switch, type IconName, type IconTone } from "./settingsUi";
import { resetTips } from "../editor/writingHints";
import { IS_IPHONE, IS_TOUCH_DEVICE } from "../platform";
import { LINE_STYLES, STYLE_LABELS, type LineStyle } from "../editor/styles";
import {
  APP_SHORTCUT_IDS,
  APP_SHORTCUT_LABELS,
  DEFAULT_APP_SHORTCUTS,
  FIXED_SHORTCUTS,
  checkAppShortcut,
  comboFromEvent,
  formatCombo,
  normalizeCombo,
  type AppShortcutId,
} from "./appShortcuts";
import {
  DEFAULT_SETTINGS,
  DEFAULT_STYLE_SHORTCUTS,
  DEFAULT_NEXT_STYLE_RULES,
  type AppSettings,
  type AutosaveInterval,
  type ThemeMode,
} from "./settings";

type TabId = "view" | "writing" | "shortcuts" | "backup";

type Props = {
  settings: AppSettings;
  onChangeSettings: (next: AppSettings) => void;
  onFullResetApp: () => Promise<void>;
  onClose: () => void;
  isStandalone?: boolean;
};

const REQUESTED_TAB_KEY = "dropkick.settings.openTab";

/** 설정을 특정 탭으로 열어 달라고 적어 둔다 (푸터 iCloud 표시 → 저장 탭). 맥은 설정이 따로 창이라 localStorage로 전한다. */
export function requestSettingsTab(tab: "view" | "writing" | "shortcuts" | "backup") {
  try {
    localStorage.setItem(REQUESTED_TAB_KEY, `${tab}:${Date.now()}`);
  } catch {
    /* 저장소를 못 쓰면 첫 탭으로 열린다 */
  }
}

function takeRequestedTab(): TabId | null {
  try {
    const raw = localStorage.getItem(REQUESTED_TAB_KEY);
    if (!raw) return null;
    localStorage.removeItem(REQUESTED_TAB_KEY);
    const [tab, at] = raw.split(":");
    // 오래전에 남은 요청은 무시한다
    if (Date.now() - Number(at) > 10_000) return null;
    return (["view", "writing", "shortcuts", "backup"] as const).find((t) => t === tab) ?? null;
  } catch {
    return null;
  }
}

export function SettingsDialog({
  settings,
  onChangeSettings,
  onFullResetApp,
  onClose,
  isStandalone,
}: Props) {
  const [tipsReset, setTipsReset] = useState(false);
  const [tab, setTab] = useState<TabId>(() => takeRequestedTab() ?? "view");
  // 맥: 설정 창이 이미 열려 있으면 다른 창(본 창)에서 적어 둔 탭으로 바꾼다
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== REQUESTED_TAB_KEY || !e.newValue) return;
      const next = takeRequestedTab();
      if (next) setTab(next);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);
  const [confirmResetAll, setConfirmResetAll] = useState(false);
  // 기본 저장 위치를 보여 주려고 자동 폴더(iCloud Drive › DropKick, 없으면 문서 폴더)를 한 번 읽어 둔다
  const [folders, setFolders] = useState({ automatic: "", cloud: "" });
  useEffect(() => {
    void (async () => {
      const [automatic, cloud] = await Promise.all([automaticProjectFolder(), cloudFolder()]);
      setFolders({ automatic, cloud });
      // 맥: 예전 기본값(문서 폴더)이 남아 있으면 새 기본값(iCloud › DropKick)으로 돌린다
      const saved = settings.projectFolder;
      if (saved && saved !== DEVICE_FOLDER_SETTING && cloud && (await isOldDefault(saved))) patch({ projectFolder: "" });
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const projectFolder = settings.projectFolder || folders.automatic;
  const chooseProjectFolder = async () => {
    try {
      const { open } = await import("@tauri-apps/plugin-dialog");
      const chosen = await open({ directory: true, multiple: false, title: "기본 저장 위치 고르기", defaultPath: projectFolder || undefined });
      if (typeof chosen !== "string") return;
      // 자동 폴더(iCloud DropKick 또는 문서 폴더)를 고르면 기본값(빈 글)으로 둔다
      patch({ projectFolder: chosen.replace(/\/+$/, "") === folders.automatic.replace(/\/+$/, "") ? "" : chosen });
    } catch {
      /* 앱 밖에서는 폴더 고르기 창을 열 수 없다 */
    }
  };
  const [position, setPosition] = useState({ x: 0, y: 0 });

  const dragRef = useRef<{
    startX: number;
    startY: number;
    posX: number;
    posY: number;
  } | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const handlePointerDown = (e: React.PointerEvent<HTMLElement>) => {
    // 탭 버튼 등 클릭 시에는 드래그를 시작하지 않음
    const target = e.target as HTMLElement;
    if (target.closest("button, input, a, select, textarea")) {
      return;
    }

    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      posX: position.x,
      posY: position.y,
    };

    const handlePointerMove = (moveEvent: PointerEvent) => {
      if (!dragRef.current) return;
      // 손 뗌을 놓쳤으면(트랙패드 탭) 창이 마우스를 따라다니지 않게 끝낸다
      if ((moveEvent.buttons & 1) === 0) {
        handlePointerUp();
        return;
      }
      const dx = moveEvent.clientX - dragRef.current.startX;
      const dy = moveEvent.clientY - dragRef.current.startY;
      setPosition({
        x: dragRef.current.posX + dx,
        y: dragRef.current.posY + dy,
      });
    };

    const handlePointerUp = () => {
      dragRef.current = null;
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
  };

  const patch = (partial: Partial<AppSettings>) => {
    onChangeSettings({ ...settings, ...partial });
  };

  // 앱 단축키: "바꾸기"를 누른 뒤 원하는 키를 누르면 지정된다.
  const [recording, setRecording] = useState<AppShortcutId | null>(null);
  const [shortcutError, setShortcutError] = useState<string | null>(null);
  useEffect(() => {
    if (!recording) return;
    const onKey = (e: KeyboardEvent) => {
      if (["Meta", "Control", "Alt", "Shift"].includes(e.key)) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.key === "Escape") {
        setRecording(null);
        setShortcutError(null);
        return;
      }
      const combo = comboFromEvent(e);
      if (!combo) {
        setShortcutError("⌘를 누른 채 글자나 숫자 키를 눌러 주세요.");
        return;
      }
      const problem = checkAppShortcut(
        recording,
        combo,
        settings.appShortcuts,
        Object.values(settings.styleShortcuts ?? DEFAULT_STYLE_SHORTCUTS),
      );
      if (problem) {
        setShortcutError(problem);
        return;
      }
      patch({ appShortcuts: { ...settings.appShortcuts, [recording]: normalizeCombo(combo) } });
      setRecording(null);
      setShortcutError(null);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recording, settings]);

  const TABS: { id: TabId; label: string; icon: IconName; tone: IconTone }[] = [
    { id: "view", label: "화면", icon: "theme", tone: "blue" },
    { id: "writing", label: "쓰기", icon: "pen", tone: "orange" },
    { id: "shortcuts", label: "단축키", icon: "keyboard", tone: "purple" },
    { id: "backup", label: "저장", icon: "backup", tone: "green" },
  ].filter((t) => !(IS_IPHONE && t.id === "shortcuts")) as { id: TabId; label: string; icon: IconName; tone: IconTone }[];
  // 아이폰에는 키보드 단축키가 없어서 단축키 탭을 뺀다
  const current = TABS.find((t) => t.id === tab) ?? TABS[0];
  const backupChoices = Array.from(new Set([10, 15, 30, 50, 100, settings.backupKeepCount])).sort((a, b) => a - b);

  const content = (
    <div
      className={`dialog settings-dialog settings-mac ${isStandalone ? "settings-standalone-dialog" : ""}`}
      role="dialog"
      aria-label="설정"
      style={{
        transform: !isStandalone && (position.x || position.y) ? `translate(${position.x}px, ${position.y}px)` : undefined,
      }}
      onMouseDown={(e) => e.stopPropagation()}
    >
      <nav className="settings-nav" aria-label="설정 메뉴" onPointerDown={!isStandalone ? handlePointerDown : undefined}>
        <h2 className="settings-nav-title">설정</h2>
        <div role="tablist" aria-orientation="vertical">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              className={tab === t.id ? "settings-nav-item active" : "settings-nav-item"}
              onClick={() => setTab(t.id)}
            >
              <SettingsIcon name={t.icon} tone={t.tone} />
              {t.label}
            </button>
          ))}
        </div>
      </nav>

      <div className="settings-main">
        <header className="settings-main-head" onPointerDown={!isStandalone ? handlePointerDown : undefined}>
          <h2>{current.label}</h2>
          {!isStandalone && (
            <button type="button" className="settings-close" aria-label="닫기" onClick={onClose}>
              ×
            </button>
          )}
        </header>

        <div className="settings-body">
          {tab === "view" && (
            <div className="settings-section">
              <Group title="모양">
                <Row icon="theme" tone="blue" label="화면 테마">
                  {(() => {
                    const themes: { value: ThemeMode; label: string }[] = [
                      { value: "system", label: "맥 설정 따르기" },
                      { value: "light", label: "밝게" },
                      { value: "dark", label: "어둡게" },
                    ];
                    const at = Math.max(0, themes.findIndex((t) => t.value === settings.theme));
                    return (
                      <div className="settings-theme-slider" role="radiogroup" aria-label="화면 테마">
                        <span className="settings-theme-knob" style={{ transform: `translateX(${at * 28}px)` }} aria-hidden="true" />
                        {themes.map((t) => (
                          <button
                            key={t.value}
                            type="button"
                            role="radio"
                            aria-checked={settings.theme === t.value}
                            aria-label={t.label}
                            title={t.label}
                            className="settings-theme-cell"
                            onClick={() => patch({ theme: t.value })}
                          >
                            <span className={`settings-theme-dot swatch-${t.value}`} />
                          </button>
                        ))}
                      </div>
                    );
                  })()}
                </Row>
                <Row icon="line" tone="blue" label="현재 줄 강조" info="커서가 있는 줄에 옅은 배경과 요소 이름표를 보여 줘요.">
                  <Switch
                    label="현재 줄 강조"
                    checked={settings.highlightCurrentLine}
                    onChange={(v) => patch({ highlightCurrentLine: v })}
                  />
                </Row>
              </Group>

              <Group title="도움">
                <Row icon="hint" tone="teal" label="요소 도움말" info="스크립트 작성 시 처음 쓰는 요소는 짧게 알려 줘요. 상태 막대에 ⏎·Tab을 누르면 바뀔 요소도 보여 줘요.">
                  <button
                    type="button"
                    className="settings-btn"
                    title="이미 본 요소 알림을 다시 처음처럼 보여 줘요."
                    disabled={tipsReset}
                    onClick={() => {
                      resetTips();
                      setTipsReset(true);
                    }}
                  >
                    {tipsReset ? "✓ 처음 알림 다시 보기" : "처음 알림 다시 보기"}
                  </button>
                  <Switch label="요소 도움말" checked={settings.showWritingHints} onChange={(v) => patch({ showWritingHints: v })} />
                </Row>
                {/* 하단 명대사는 맥에서만 (아이폰·아이패드판에는 명대사를 넣지 않는다) */}
                {!__IOS_BUILD__ && !IS_TOUCH_DEVICE && (
                <Row
                  icon="quote"
                  tone="teal"
                  label="하단 명대사"
                  info="출처: 한국영상자료원 한국영화박물관 기획전시 <대사극장: 한국영화를 만든 위대한 대사들>"
                  sub="화면 아래에 한국 영화 명대사가 가끔 올라와요. 나만의 명대사를 적으면 함께 섞여 나와요."
                  below={
                    <textarea
                      className="settings-custom-quotes"
                      rows={2}
                      value={settings.customQuotes}
                      placeholder="나만의 명대사 (한 줄에 하나, 두 줄까지)"
                      disabled={!settings.showFooterQuotes}
                      aria-label="나만의 명대사"
                      onChange={(e) => patch({ customQuotes: limitCustomQuotes(e.target.value) })}
                    />
                  }
                >
                  <Switch label="하단 명대사" checked={settings.showFooterQuotes} onChange={(v) => patch({ showFooterQuotes: v })} />
                </Row>
                )}
              </Group>
            </div>
          )}

          {tab === "writing" && (
            <div className="settings-section">
              <Group title="표지 기본값" info="새 프로젝트 표지에 이름과 연락처가 자동으로 채워져요.">
                <Row icon="person" tone="orange" label="작가 이름">
                  <input
                    type="text"
                    className="settings-input"
                    aria-label="기본 작가 이름"
                    value={settings.defaultAuthor}
                    placeholder="예: 홍길동"
                    onChange={(e) => patch({ defaultAuthor: e.target.value })}
                  />
                </Row>
                <Row icon="contact" tone="orange" label="연락처">
                  <input
                    type="text"
                    className="settings-input"
                    aria-label="기본 연락처"
                    value={settings.defaultContact}
                    placeholder="예: writer@example.com"
                    onChange={(e) => patch({ defaultContact: e.target.value })}
                  />
                </Row>
              </Group>

              <Group title="자동 완성 · 표시">
                <Row icon="person" tone="orange" label="인물 이름 자동 완성">
                  <Switch
                    label="인물 이름 자동 완성"
                    checked={settings.characterAutocomplete}
                    onChange={(v) => patch({ characterAutocomplete: v })}
                  />
                </Row>
                <Row icon="place" tone="orange" label="장소 자동 완성">
                  <Switch label="장소 자동 완성" checked={settings.sceneAutocomplete} onChange={(v) => patch({ sceneAutocomplete: v })} />
                </Row>
                <Row icon="number" tone="orange" label="원고에 씬 번호 표시">
                  <Switch label="원고에 씬 번호 표시" checked={settings.showSceneNumbers} onChange={(v) => patch({ showSceneNumbers: v })} />
                </Row>
              </Group>
            </div>
          )}

          {tab === "shortcuts" && (
            <div className="settings-section">
              <Group
                title="요소 단축키 및 줄바꿈"
                footer={
                  <>
                    <button type="button" className="settings-link" onClick={() => patch({ styleShortcuts: DEFAULT_STYLE_SHORTCUTS })}>
                      단축키 기본값으로 복원
                    </button>
                    <button type="button" className="settings-link" onClick={() => patch({ nextStyleOnEnter: DEFAULT_NEXT_STYLE_RULES })}>
                      줄바꿈 기본값으로 복원
                    </button>
                  </>
                }
              >
                <div className="settings-style-table">
                  <div className="settings-row settings-row-head">
                    <div className="settings-row-main">
                      <span className="settings-style-name">요소</span>
                      <span className="settings-style-key">단축키</span>
                      <span className="settings-style-next">
                        줄바꿈 요소
                        <Info text="줄바꿈 시 자동 변경되는 요소를 설정합니다." />
                      </span>
                    </div>
                  </div>
                  {LINE_STYLES.map((style) => (
                    <div key={style} className="settings-row">
                      <div className="settings-row-main">
                        <span className="settings-style-name">{STYLE_LABELS[style]}</span>
                        <span className="settings-style-key">
                          <Popup
                            label={`${STYLE_LABELS[style]} 단축키`}
                            value={settings.styleShortcuts?.[style] ?? `${LINE_STYLES.indexOf(style) + 1}`}
                            options={["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((k) => ({ value: k, label: `⌘${k}` }))}
                            onChange={(k) => patch({ styleShortcuts: { ...(settings.styleShortcuts ?? DEFAULT_STYLE_SHORTCUTS), [style]: k } })}
                          />
                        </span>
                        <span className="settings-style-next">
                          <Popup
                            label={`${STYLE_LABELS[style]} 다음 요소`}
                            value={settings.nextStyleOnEnter?.[style] ?? DEFAULT_NEXT_STYLE_RULES[style]}
                            options={LINE_STYLES.map((s) => ({ value: s, label: STYLE_LABELS[s] }))}
                            onChange={(next) =>
                              patch({ nextStyleOnEnter: { ...(settings.nextStyleOnEnter ?? DEFAULT_NEXT_STYLE_RULES), [style]: next as LineStyle } })
                            }
                          />
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </Group>

              <Group
                title="화면 단축키"
                footer={
                  <button
                    type="button"
                    className="settings-link"
                    onClick={() => {
                      setRecording(null);
                      setShortcutError(null);
                      patch({ appShortcuts: DEFAULT_APP_SHORTCUTS });
                    }}
                  >
                    기본값으로 복원
                  </button>
                }
              >
                {APP_SHORTCUT_IDS.map((id) => (
                  <Row key={id} label={APP_SHORTCUT_LABELS[id]}>
                    <kbd className="settings-kbd">{recording === id ? "키를 누르세요…" : formatCombo(settings.appShortcuts[id])}</kbd>
                    <button
                      type="button"
                      className="settings-btn"
                      onClick={() => {
                        setShortcutError(null);
                        setRecording(recording === id ? null : id);
                      }}
                    >
                      {recording === id ? "취소" : "바꾸기"}
                    </button>
                  </Row>
                ))}
              </Group>
              {shortcutError && (
                <p className="settings-shortcut-error" role="alert">
                  {shortcutError}
                </p>
              )}

              <Group title="메뉴 단축키">
                {FIXED_SHORTCUTS.map((s) => (
                  <Row key={s.label} label={s.label}>
                    <kbd className="settings-kbd">{s.keys}</kbd>
                  </Row>
                ))}
              </Group>
            </div>
          )}

          {tab === "backup" && (
            <div className="settings-section">
              <Group title="자동 저장 · 백업">
                <Row icon="clock" tone="green" label="자동 저장">
                  <Popup
                    label="자동 저장 간격"
                    value={settings.autosaveDelayMs}
                    options={
                      [
                        { value: 3000, label: "3초 뒤 (기본)" },
                        { value: 10000, label: "10초 뒤" },
                        { value: 30000, label: "30초 뒤" },
                        { value: 0, label: "끄기" },
                      ] as { value: AutosaveInterval; label: string }[]
                    }
                    onChange={(v) => patch({ autosaveDelayMs: v })}
                  />
                </Row>
                <Row icon="backup" tone="green" label="백업 보관 개수">
                  <Popup
                    label="백업 보관 개수"
                    value={settings.backupKeepCount}
                    options={backupChoices.map((n) => ({ value: n, label: n === 30 ? "30개 (기본)" : `${n}개` }))}
                    onChange={(n) => patch({ backupKeepCount: n })}
                  />
                </Row>
                <Row icon="open" tone="green" label="마지막 프로젝트 자동 열기">
                  <Switch
                    label="마지막 프로젝트 자동 열기"
                    checked={settings.openLastProjectOnStart}
                    onChange={(v) => patch({ openLastProjectOnStart: v })}
                  />
                </Row>
              </Group>

              <Group title="프로젝트 파일">
                {IS_TOUCH_DEVICE ? (
                  // 아이패드·아이폰: 폴더 고르기 창이 없어서 iCloud / 이 기기 중에서 고른다
                  <Row
                    icon="open"
                    tone="green"
                    label="기본 저장 위치"
                    sub="iCloud › DropKick에 두면, 맥북, 아이패드, 아이폰에서 공유가 가능해요."
                  >
                    <Popup
                      label="기본 저장 위치"
                      value={settings.projectFolder === DEVICE_FOLDER_SETTING || !folders.cloud ? "device" : "cloud"}
                      options={[
                        ...(folders.cloud ? [{ value: "cloud" as const, label: "iCloud Drive › DropKick" }] : []),
                        { value: "device" as const, label: IS_IPHONE ? "나의 iPhone › DropKick" : "나의 iPad › DropKick" },
                      ]}
                      onChange={(next) => patch({ projectFolder: next === "device" ? DEVICE_FOLDER_SETTING : "" })}
                    />
                  </Row>
                ) : (
                <Row
                  icon="open"
                  tone="green"
                  label="기본 저장 위치"
                  sub="iCloud › DropKick에 두면, 맥북, 아이패드, 아이폰에서 공유가 가능해요."
                  below={
                    <button
                      type="button"
                      className="settings-path-btn"
                      title={projectFolder ? `${projectFolder}\n눌러서 다른 폴더 고르기` : "눌러서 다른 폴더 고르기"}
                      onClick={chooseProjectFolder}
                    >
                      <span className="settings-path-text">{projectFolder ? folderLabel(projectFolder, folders.cloud) : "문서 폴더"}</span>
                      <span className="settings-path-action">변경…</span>
                    </button>
                  }
                />
                )}
                {!IS_TOUCH_DEVICE && (
                <Row
                  icon="package"
                  tone="green"
                  label="프로젝트 안의 파일"
                  sub="프로젝트(.dropkick)는 Finder에서 파일 하나로 보이지만, 안에는 여러 파일이 들어 있어요."
                  below={
                    <div className="settings-package-steps">
                      <figure>
                        <img src={packageMenuImage} alt="Finder에서 .dropkick 파일을 우클릭한 메뉴의 패키지 내용 보기" />
                        <figcaption>
                          <b>1</b> Finder에서 <b>제목.dropkick</b>을 우클릭하고 <b>패키지 내용 보기</b>
                        </figcaption>
                      </figure>
                      <figure>
                        <img src={packageFilesImage} alt="패키지 안의 개요·기타·메모·인물 설정 폴더와 메인 스크립트.fountain, project.json" />
                        <figcaption>
                          <b>2</b> 사이드바 모양 그대로 폴더와 파일이 들어 있어요. 원고는 <code>.fountain</code>, 문서는{" "}
                          <code>.md</code>, 프로젝트 정보는 <code>project.json</code>
                        </figcaption>
                      </figure>
                    </div>
                  }
                />
                )}
              </Group>

              <Group title="휴지통">
                <Row icon="trash" tone="green" label="자동 비우기">
                  <Popup
                    label="휴지통 자동 비우기"
                    value={settings.trashAutoEmptyDays}
                    options={
                      [
                        { value: 0, label: "비울 때까지 보관" },
                        { value: 7, label: "7일 뒤" },
                        { value: 30, label: "30일 뒤 (기본)" },
                      ] as { value: TrashAutoEmptyDays; label: string }[]
                    }
                    onChange={(v) => patch({ trashAutoEmptyDays: v })}
                  />
                </Row>
              </Group>

              <Group title="되돌리기 · 초기화">
                <Row icon="undo" tone="green" label="설정만 기본값으로" info="양식과 프로젝트는 그대로 두고 설정만 처음 값으로 되돌려요.">
                  <button type="button" className="settings-btn" onClick={() => onChangeSettings(DEFAULT_SETTINGS)}>
                    되돌리기
                  </button>
                </Row>
                <Row
                  icon="warning"
                  tone="green"
                  danger
                  label="프로그램 전체 초기화"
                  info="설정·추가한 양식·최근 기록을 모두 지우고 처음 설치한 상태로 돌아가요."
                  below={<span className="settings-row-note">저장해 둔 .dropkick 프로젝트 파일은 지워지지 않아요.</span>}
                >
                  {confirmResetAll ? (
                    <>
                      <button type="button" className="settings-btn" onClick={() => setConfirmResetAll(false)}>
                        취소
                      </button>
                      <button
                        type="button"
                        className="settings-btn danger-solid"
                        onClick={async () => {
                          setConfirmResetAll(false);
                          await onFullResetApp();
                        }}
                      >
                        정말 초기화
                      </button>
                    </>
                  ) : (
                    <button type="button" className="settings-btn danger" onClick={() => setConfirmResetAll(true)}>
                      초기화…
                    </button>
                  )}
                </Row>
              </Group>
            </div>
          )}
        </div>
      </div>
    </div>
  );

    if (isStandalone) {
      return content;
    }

    return (
      <div className="dialog-backdrop" onMouseDown={onClose}>
        {content}
      </div>
    );
  }
