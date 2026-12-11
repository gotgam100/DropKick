import { useEffect, useRef, useState } from "react";
import { IS_TOUCH_DEVICE } from "../platform";
import { loadSettings } from "../settings/settings";
import type { SceneNumberSide } from "../fountain/fountain";
import { MAX_SCENE_START, sceneNumberSideOf, sceneStartOf, type ScriptSettings } from "../project/scriptSettings";
import { Group, Popup, Row, Switch } from "../settings/settingsUi";
import { SettingsPreview } from "./SettingsPreview";
import { COVER_FIELDS, readTitlePage, writeTitlePage, type CoverField, type TitlePageFields } from "./titlePage";

type Props = {
  scriptName: string;
  titlePage: string | null;
  settings: ScriptSettings | undefined;
  onSave: (titlePage: string | null, settings: ScriptSettings) => void;
  onClose: () => void;
};

const FIELDS: { key: CoverField; label: string; placeholder: string; multiline?: boolean }[] = [
  { key: "title", label: "제목", placeholder: "드롭킥" },
  { key: "source", label: "부제 혹은 원작", placeholder: "부제나 원작이 있으면 적습니다" },
  { key: "author", label: "작가", placeholder: "이름" },
  { key: "draftDate", label: "날짜/고", placeholder: "2026-10-25 / 1고" },
  { key: "contact", label: "연락처", placeholder: "전화번호, 이메일 (여러 줄 가능)", multiline: true },
];

type Tab = "cover" | "script";

/**
 * 스크립트 설정: 지금 열린 스크립트의 설정.
 *  - 표지: 항목마다 켜고 끌 수 있다. 끈 항목은 PDF·Word 표지에서 빠지고, 모두 끄면 표지가 없다.
 *  - 스크립트 설정: 첫 씬 번호, PDF 워터마크
 */
export function ScriptSettingsDialog({ scriptName, titlePage, settings, onSave, onClose }: Props) {
  const [tab, setTab] = useState<Tab>("cover");
  const [fields, setFields] = useState<TitlePageFields>(() => {
    const parsed = readTitlePage(titlePage);
    const appSettings = loadSettings();
    return {
      ...parsed,
      author: parsed.author || appSettings.defaultAuthor || "",
      contact: parsed.contact || appSettings.defaultContact || "",
    };
  });
  const [off, setOff] = useState<Set<CoverField>>(() => new Set(settings?.coverOff ?? []));
  const [sceneStart, setSceneStart] = useState(String(sceneStartOf(settings)));
  const [sceneNumbers, setSceneNumbers] = useState<SceneNumberSide>(sceneNumberSideOf(settings));
  const [watermark, setWatermark] = useState(settings?.watermark ?? "");
  const [printSections, setPrintSections] = useState(settings?.printSections === true);
  const [printSynopsis, setPrintSynopsis] = useState(settings?.printSynopsis === true);
  const firstRef = useRef<HTMLInputElement>(null);

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // 처음 열 때 한 번만 제목 칸에 커서를 둔다. 아이폰·아이패드는 키보드가 저절로 올라오지 않게 두지 않는다.
  // (예전에는 onClose가 바뀔 때마다 = 앱이 다시 그려질 때마다 제목 칸을 다시 잡아서,
  //  아이폰에서 키보드가 올라오며 화면이 다시 그려지면 또 잡는 일이 되풀이되어 앱이 멈췄다)
  useEffect(() => {
    if (!IS_TOUCH_DEVICE) firstRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const toggle = (key: CoverField) =>
    setOff((set) => {
      const next = new Set(set);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  // 켜 둔 항목 중 내용이 있는 게 없으면 표지가 없다.
  const coverCount = COVER_FIELDS.filter((key) => !off.has(key) && fields[key].trim() !== "").length;
  const startNumber = Number(sceneStart);
  const startValid = Number.isInteger(startNumber) && startNumber >= 1 && startNumber <= MAX_SCENE_START;

  const save = () => {
    if (!startValid) {
      setTab("script");
      return;
    }
    onSave(writeTitlePage(fields, titlePage), {
      coverOff: COVER_FIELDS.filter((key) => off.has(key)),
      sceneStart: startNumber,
      sceneNumbers,
      watermark,
      printSections,
      printSynopsis,
    });
    onClose();
  };

  return (
    <div className="dialog-backdrop" onMouseDown={onClose}>
      <form
        className="dialog script-settings-dialog settings-mac-lite"
        role="dialog"
        aria-label="스크립트 설정"
        onMouseDown={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <h2>스크립트 설정</h2>
        <p className="dialog-hint">"{scriptName}" 스크립트에만 적용됩니다.</p>

        <div className="script-settings-body">
          <div className="settings-form">
        <div className="settings-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={tab === "cover"} className={tab === "cover" ? "active" : ""} onClick={() => setTab("cover")}>
            표지
          </button>
          <button type="button" role="tab" aria-selected={tab === "script"} className={tab === "script" ? "active" : ""} onClick={() => setTab("script")}>
            씬 번호 · 내보내기
          </button>
        </div>

        {tab === "cover" ? (
          <div className="script-settings-groups">
            <Group
              title="표지 항목"
              info="PDF와 Word의 첫 장에 들어가요. 켠 항목만 표지에 나오고, 모두 끄면 표지가 없어요."
              footer={coverCount === 0 ? <span className="cover-none">지금은 표지가 없어요.</span> : undefined}
            >
              <div className="cover-card">
                {FIELDS.map((field, i) => {
                  const isOff = off.has(field.key);
                  return (
                    <Row key={field.key} label={field.label}>
                      <div className={`cover-field-input${isOff ? " off" : ""}`}>
                        {field.multiline ? (
                          <textarea
                            rows={2}
                            className="settings-input"
                            aria-label={field.label}
                            value={fields[field.key]}
                            placeholder={field.placeholder}
                            onChange={(e) => setFields({ ...fields, [field.key]: e.target.value })}
                          />
                        ) : (
                          <input
                            ref={i === 0 ? firstRef : undefined}
                            className="settings-input"
                            aria-label={field.label}
                            value={fields[field.key]}
                            placeholder={field.placeholder}
                            onChange={(e) => setFields({ ...fields, [field.key]: e.target.value })}
                          />
                        )}
                      </div>
                      <Switch checked={!isOff} onChange={() => toggle(field.key)} label={`표지에 ${field.label} 넣기`} />
                    </Row>
                  );
                })}
              </div>
            </Group>
          </div>
        ) : (
          <div className="script-settings-groups">
            <Group title="씬 번호">
              <Row
                icon="number"
                tone="blue"
                label="첫 씬 번호"
                info="첫 씬이 이 번호로 시작하고 다음 씬부터 하나씩 늘어나요. (예: 10을 넣으면 10, 11, 12…)"
                below={!startValid ? <span className="cover-none">1 이상의 정수를 넣어 주세요.</span> : undefined}
              >
                <input
                  type="number"
                  className="settings-input script-scene-start"
                  aria-label="첫 씬 번호"
                  min={1}
                  max={MAX_SCENE_START}
                  step={1}
                  value={sceneStart}
                  onChange={(e) => setSceneStart(e.target.value)}
                  aria-invalid={!startValid}
                />
              </Row>
              <Row
                icon="number"
                tone="blue"
                label="씬 번호 위치"
                info="왼쪽만(기본): 왼쪽 여백에만 1. 처럼 점을 붙여 찍어요. 양쪽: 씬헤딩 왼쪽과 오른쪽 여백에 숫자만 찍어요(할리우드 촬영고). 화면과 PDF에 함께 적용돼요."
              >
                <Popup
                  value={sceneNumbers}
                  options={[
                    { value: "left", label: "왼쪽만" },
                    { value: "both", label: "양쪽" },
                  ]}
                  onChange={setSceneNumbers}
                  label="씬 번호 위치"
                />
              </Row>
            </Group>
            <Group title="PDF">
              <Row
                icon="watermark"
                tone="teal"
                label="워터마크"
                info="PDF의 모든 쪽 위에 이 글이 기울어진 글씨로 흐리게(불투명도 10%) 반복해서 찍혀요. 비워 두면 찍지 않아요."
                below={
                  <input
                    className="settings-input script-watermark"
                    aria-label="워터마크"
                    value={watermark}
                    placeholder="예: 홍길동 전용 · 외부 유출 금지"
                    onChange={(e) => setWatermark(e.target.value)}
                  />
                }
              />
            </Group>
            <Group title="내보낼 때" info="끄면(기본) 막·시퀀스·씬 요약은 PDF·Word에 나오지 않아요.">
              <Row icon="export" tone="orange" label="막·시퀀스 제목 넣기">
                <Switch checked={printSections} onChange={setPrintSections} label="막·시퀀스 제목 넣기" />
              </Row>
              <Row icon="export" tone="orange" label="씬 요약 넣기">
                <Switch checked={printSynopsis} onChange={setPrintSynopsis} label="씬 요약 넣기" />
              </Row>
            </Group>
          </div>
        )}
          </div>
          <SettingsPreview tab={tab} fields={fields} off={off} watermark={watermark} print={{ sections: printSections, synopsis: printSynopsis }} />
        </div>

        <div className="dialog-actions">
          <button type="button" onClick={onClose}>
            취소
          </button>
          <button type="submit" className="primary">
            적용
          </button>
        </div>
      </form>
    </div>
  );
}
