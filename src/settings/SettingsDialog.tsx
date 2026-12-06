import { useEffect, useRef, useState } from "react";
import type { TrashAutoEmptyDays } from "../project/trash";
import { limitCustomQuotes } from "../footer/quoteFlow";
import { resetTips } from "../editor/writingHints";
import { LINE_STYLES, STYLE_LABELS, type LineStyle } from "../editor/styles";
import {
  APP_SHORTCUT_IDS,
  APP_SHORTCUT_LABELS,
  DEFAULT_APP_SHORTCUTS,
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

export function SettingsDialog({
  settings,
  onChangeSettings,
  onFullResetApp,
  onClose,
  isStandalone,
}: Props) {
  const [tipsReset, setTipsReset] = useState(false);
  const [tab, setTab] = useState<TabId>("view");
  const [confirmResetAll, setConfirmResetAll] = useState(false);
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

  // 추가한 양식 JSON 파일로 내보내기
  const content = (
    <div
      className={`dialog settings-dialog ${isStandalone ? "settings-standalone-dialog" : ""}`}
      role="dialog"
      aria-label="설정"
      style={{
        transform: !isStandalone && (position.x || position.y) ? `translate(${position.x}px, ${position.y}px)` : undefined,
      }}
      onMouseDown={(e) => e.stopPropagation()}
    >
      <header
        className="settings-header"
        onPointerDown={!isStandalone ? handlePointerDown : undefined}
      >
          <h2>설정</h2>
          <div className="settings-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={tab === "view"}
              className={tab === "view" ? "active" : ""}
              onClick={() => setTab("view")}
            >
              화면
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "writing"}
              className={tab === "writing" ? "active" : ""}
              onClick={() => setTab("writing")}
            >
              집필
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "shortcuts"}
              className={tab === "shortcuts" ? "active" : ""}
              onClick={() => setTab("shortcuts")}
            >
              단축키
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "backup"}
              className={tab === "backup" ? "active" : ""}
              onClick={() => setTab("backup")}
            >
              저장
            </button>
          </div>
        </header>

        <div className="settings-body">
          {tab === "view" && (
            <div className="settings-section">
              <h3 className="settings-group-title">모양</h3>
              <div className="settings-item">
                <div className="settings-item-label">
                  <strong>화면 테마</strong>
                  <span>앱과 원고 종이의 밝기를 골라요.</span>
                </div>
                <div className="settings-seg-group">
                  {(
                    [
                      { value: "system", label: "맥 설정 따르기" },
                      { value: "light", label: "밝은 모드" },
                      { value: "dark", label: "어두운 모드" },
                    ] as { value: ThemeMode; label: string }[]
                  ).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      className={settings.theme === opt.value ? "active" : ""}
                      onClick={() => patch({ theme: opt.value })}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <label className="settings-toggle-row">
                <div className="settings-item-label">
                  <strong>현재 줄 강조 표시</strong>
                  <span>커서가 있는 줄에 배경과 요소 이름표를 보여 줘요.</span>
                </div>
                <input
                  type="checkbox"
                  checked={settings.highlightCurrentLine}
                  onChange={(e) => patch({ highlightCurrentLine: e.target.checked })}
                />
              </label>

              <h3 className="settings-group-title">도움</h3>
              <div className="settings-toggle-row">
                <div className="settings-item-label">
                  <strong>요소 도움말</strong>
                  <span>
                    스크립트 작성 시 처음 쓰는 요소는 짧게 알려 줘요.{" "}
                    <button
                      type="button"
                      className="settings-inline-link"
                      onClick={() => {
                        resetTips();
                        setTipsReset(true);
                      }}
                    >
                      {tipsReset ? "✓ 처음 알림이 다시 보여요" : "처음 알림 다시 보기"}
                    </button>
                  </span>
                </div>
                <input
                  type="checkbox"
                  aria-label="요소 도움말"
                  checked={settings.showWritingHints}
                  onChange={(e) => patch({ showWritingHints: e.target.checked })}
                />
              </div>

              <div className="settings-item">
                <div className="settings-item-label">
                  <div className="settings-item-head">
                    <strong>하단 명대사</strong>
                    <input
                      type="checkbox"
                      aria-label="하단 명대사 보이기"
                      checked={settings.showFooterQuotes}
                      onChange={(e) => patch({ showFooterQuotes: e.target.checked })}
                    />
                  </div>
                  <span>화면 아래에 한국 영화 명대사가 가끔 올라와요.</span>
                  <span className="settings-source">출처: 한국영상자료원 한국영화박물관 기획전시 &lt;대사극장: 한국영화를 만든 위대한 대사들&gt; 중에서</span>
                </div>
                <div className="settings-item-label settings-custom-head">
                  <span className="settings-subtitle">나만의 명대사</span>
                  <span>두 줄까지, 줄마다 하나씩 적으면 적은 그대로 섞여 나와요.</span>
                </div>
                <textarea
                  className="settings-custom-quotes"
                  rows={2}
                  value={settings.customQuotes}
                  placeholder={'예: "살아있네!" <범죄와의 전쟁>'}
                  disabled={!settings.showFooterQuotes}
                  onChange={(e) => patch({ customQuotes: limitCustomQuotes(e.target.value) })}
                />
              </div>
            </div>
          )}

          {tab === "writing" && (
            <div className="settings-section">
              <h3 className="settings-group-title">표지</h3>
              <div className="settings-item">
                <div className="settings-item-label">
                  <strong>표지 기본 작가 정보</strong>
                  <span>새 프로젝트 표지에 이름과 연락처가 자동으로 채워져요.</span>
                </div>
                <div className="settings-fields-grid">
                  <label className="dialog-field">
                    <span>작가 이름</span>
                    <input
                      type="text"
                      value={settings.defaultAuthor}
                      placeholder="예: 홍길동"
                      onChange={(e) => patch({ defaultAuthor: e.target.value })}
                    />
                  </label>
                  <label className="dialog-field">
                    <span>연락처</span>
                    <textarea
                      rows={2}
                      value={settings.defaultContact}
                      placeholder="예: writer@example.com / 010-0000-0000"
                      onChange={(e) => patch({ defaultContact: e.target.value })}
                    />
                  </label>
                </div>
              </div>

              <h3 className="settings-group-title">자동 완성 · 표시</h3>
              <label className="settings-toggle-row">
                <div className="settings-item-label">
                  <strong>인물 이름 자동 완성</strong>
                  <span>인물 줄에서 앞서 나온 이름을 추천해요.</span>
                </div>
                <input
                  type="checkbox"
                  checked={settings.characterAutocomplete}
                  onChange={(e) => patch({ characterAutocomplete: e.target.checked })}
                />
              </label>

              <label className="settings-toggle-row">
                <div className="settings-item-label">
                  <strong>씬헤딩(장소) 자동 완성</strong>
                  <span>씬헤딩에서 앞서 쓴 장소를 추천해요.</span>
                </div>
                <input
                  type="checkbox"
                  checked={settings.sceneAutocomplete}
                  onChange={(e) => patch({ sceneAutocomplete: e.target.checked })}
                />
              </label>

              <label className="settings-toggle-row">
                <div className="settings-item-label">
                  <strong>원고 화면에 씬 번호 표시</strong>
                  <span>씬헤딩 양옆에 씬 번호를 보여 줘요.</span>
                </div>
                <input
                  type="checkbox"
                  checked={settings.showSceneNumbers}
                  onChange={(e) => patch({ showSceneNumbers: e.target.checked })}
                />
              </label>

              <h3 className="settings-group-title">줄바꿈</h3>
              <div className="settings-item">
                <div className="settings-item-label">
                  <strong>Enter 다음 요소</strong>
                  <span>줄 끝에서 Enter를 누르면 다음 줄이 될 요소예요.</span>
                </div>
                <div className="settings-compact-grid">
                  {LINE_STYLES.map((style) => (
                    <div key={style} className="settings-compact-row">
                      <span className="settings-compact-name">{STYLE_LABELS[style]}</span>
                      <span className="settings-rule-arrow" aria-hidden="true">→</span>
                      <select
                        className="settings-select"
                        aria-label={`${STYLE_LABELS[style]} 다음 요소`}
                        value={settings.nextStyleOnEnter?.[style] ?? DEFAULT_NEXT_STYLE_RULES[style]}
                        onChange={(e) => {
                          const next = {
                            ...(settings.nextStyleOnEnter ?? DEFAULT_NEXT_STYLE_RULES),
                            [style]: e.target.value as LineStyle,
                          };
                          patch({ nextStyleOnEnter: next });
                        }}
                      >
                        {LINE_STYLES.map((targetStyle) => (
                          <option key={targetStyle} value={targetStyle}>
                            {STYLE_LABELS[targetStyle]}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
                <div className="settings-item-action-row">
                  <button
                    type="button"
                    className="settings-btn-inline"
                    onClick={() => patch({ nextStyleOnEnter: DEFAULT_NEXT_STYLE_RULES })}
                  >
                    기본값으로 복원
                  </button>
                </div>
              </div>
            </div>
          )}

          {tab === "shortcuts" && (
            <div className="settings-section">
              <div className="settings-item">
                <div className="settings-item-label">
                  <strong>요소 단축키</strong>
                  <span>⌘와 함께 눌러 줄의 요소를 바꿔요.</span>
                </div>
                <div className="settings-compact-grid">
                  {LINE_STYLES.map((style) => (
                    <div key={style} className="settings-compact-row">
                      <span className="settings-compact-name">{STYLE_LABELS[style]}</span>
                      <span className="settings-cmd-prefix" aria-hidden="true">⌘</span>
                      <select
                        className="settings-select"
                        aria-label={`${STYLE_LABELS[style]} 단축키`}
                        value={settings.styleShortcuts?.[style] ?? `${LINE_STYLES.indexOf(style) + 1}`}
                        onChange={(e) => {
                          const next = {
                            ...(settings.styleShortcuts ?? DEFAULT_STYLE_SHORTCUTS),
                            [style]: e.target.value,
                          };
                          patch({ styleShortcuts: next });
                        }}
                      >
                        {["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"].map((k) => (
                          <option key={k} value={k}>
                            {k}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
                <div className="settings-item-action-row">
                  <button
                    type="button"
                    className="settings-btn-inline"
                    onClick={() => patch({ styleShortcuts: DEFAULT_STYLE_SHORTCUTS })}
                  >
                    기본값(⌘1~⌘7)으로 복원
                  </button>
                </div>
              </div>

              <div className="settings-item">
                <div className="settings-item-label">
                  <strong>화면 단축키</strong>
                  <span>"바꾸기"를 누르고 새 키를 누르세요. 취소는 Esc예요.</span>
                </div>
                <div className="settings-compact-list">
                  {APP_SHORTCUT_IDS.map((id) => (
                    <div key={id} className="settings-compact-row">
                      <span className="settings-compact-name">{APP_SHORTCUT_LABELS[id]}</span>
                      <kbd className="settings-kbd">
                        {recording === id ? "키를 누르세요…" : formatCombo(settings.appShortcuts[id])}
                      </kbd>
                      <button
                        type="button"
                        className="settings-btn-inline"
                        onClick={() => {
                          setShortcutError(null);
                          setRecording(recording === id ? null : id);
                        }}
                      >
                        {recording === id ? "취소" : "바꾸기"}
                      </button>
                    </div>
                  ))}
                </div>
                {shortcutError && <p className="settings-shortcut-error" role="alert">{shortcutError}</p>}
                <div className="settings-item-action-row">
                  <button
                    type="button"
                    className="settings-btn-inline"
                    onClick={() => {
                      setRecording(null);
                      setShortcutError(null);
                      patch({ appShortcuts: DEFAULT_APP_SHORTCUTS });
                    }}
                  >
                    기본값으로 복원
                  </button>
                </div>
              </div>
            </div>
          )}

          {tab === "backup" && (
            <div className="settings-section">
              <h3 className="settings-group-title">자동 저장 · 백업</h3>
              <div className="settings-item">
                <div className="settings-item-label">
                  <strong>자동 저장 간격</strong>
                  <span>입력을 멈추고 자동으로 저장하기까지 기다리는 시간이에요.</span>
                </div>
                <div className="settings-seg-group">
                  {(
                    [
                      { value: 3000, label: "3초 (기본)" },
                      { value: 10000, label: "10초" },
                      { value: 30000, label: "30초" },
                      { value: 0, label: "끄기 (⌘S 수동)" },
                    ] as { value: AutosaveInterval; label: string }[]
                  ).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      className={settings.autosaveDelayMs === opt.value ? "active" : ""}
                      onClick={() => patch({ autosaveDelayMs: opt.value })}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="settings-item">
                <div className="settings-item-label">
                  <strong>백업 보관 개수</strong>
                  <span>프로젝트 안 모든 문서를 최근 몇 번까지 백업해 둘지 정해요. (최대 100개)</span>
                </div>
                <div className="settings-backup-control">
                  <div className="settings-seg-group">
                    {[15, 30, 50, 100].map((count) => (
                      <button
                        key={count}
                        type="button"
                        className={settings.backupKeepCount === count ? "active" : ""}
                        onClick={() => patch({ backupKeepCount: count })}
                      >
                        {count === 30 ? "30개 (기본)" : `${count}개`}
                      </button>
                    ))}
                  </div>
                  <span className="settings-backup-or">직접</span>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    aria-label="백업 보관 개수"
                    className="settings-backup-number"
                    value={settings.backupKeepCount}
                    onChange={(e) => {
                      const n = Math.max(1, Math.min(100, Number(e.target.value) || 1));
                      patch({ backupKeepCount: n });
                    }}
                  />
                  <span className="muted">개</span>
                </div>
              </div>

              <label className="settings-toggle-row">
                <div className="settings-item-label">
                  <strong>마지막 프로젝트 자동 열기</strong>
                  <span>앱을 켤 때 마지막으로 작업하던 프로젝트를 열어요. 끄면 늘 새 프로젝트로 시작해요.</span>
                </div>
                <input
                  type="checkbox"
                  checked={settings.openLastProjectOnStart}
                  onChange={(e) => patch({ openLastProjectOnStart: e.target.checked })}
                />
              </label>

              <h3 className="settings-group-title">휴지통</h3>
              <div className="settings-item">
                <div className="settings-item-label">
                  <strong>휴지통 자동 비우기</strong>
                  <span>휴지통에 버린 문서를 얼마나 보관할지 정해요.</span>
                </div>
                <div className="settings-seg-group">
                  {(
                    [
                      { value: 0, label: "비울 때까지 보관" },
                      { value: 7, label: "7일 뒤" },
                      { value: 30, label: "30일 뒤 (기본)" },
                    ] as { value: TrashAutoEmptyDays; label: string }[]
                  ).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      className={settings.trashAutoEmptyDays === opt.value ? "active" : ""}
                      onClick={() => patch({ trashAutoEmptyDays: opt.value })}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <h3 className="settings-group-title">되돌리기 · 초기화</h3>
              <div className="settings-item">
                <div className="settings-item-label">
                  <strong>설정만 기본값으로 되돌리기</strong>
                  <span>양식과 프로젝트는 그대로 두고 설정만 되돌려요.</span>
                </div>
                <div className="settings-inline-actions">
                  <button type="button" onClick={() => onChangeSettings(DEFAULT_SETTINGS)}>
                    설정 기본값 복원
                  </button>
                </div>
              </div>

              <div className="settings-item settings-danger-box">
                <div className="settings-item-label">
                  <strong>프로그램 전체 초기화</strong>
                  <span>
                    설정·추가한 양식·최근 기록을 모두 지우고 처음 설치한 상태로 돌아가요. 저장해 둔{" "}
                    <code>.dropkick</code> 프로젝트 파일은 지워지지 않아요.
                  </span>
                </div>
                {confirmResetAll ? (
                  <div className="settings-reset-confirm">
                    <span>정말 프로그램을 처음 상태로 초기화할까요?</span>
                    <button
                      type="button"
                      className="danger-solid"
                      onClick={async () => {
                        setConfirmResetAll(false);
                        await onFullResetApp();
                      }}
                    >
                      전체 초기화 실행
                    </button>
                    <button type="button" onClick={() => setConfirmResetAll(false)}>
                      취소
                    </button>
                  </div>
                ) : (
                  <div className="settings-inline-actions">
                    <button
                      type="button"
                      className="danger"
                      onClick={() => setConfirmResetAll(true)}
                    >
                      프로그램 전체 초기화…
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="dialog-actions">
          <button type="button" className="primary" onClick={onClose}>
            닫기
          </button>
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
