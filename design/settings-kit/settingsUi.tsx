/* DropKick src/settings/settingsUi.tsx 복사본. settings-kit.css와 함께 쓴다. */
/**
 * 설정 화면 공통 부품 (맥 시스템 설정 모양)
 * - Switch: 켜고 끄는 스위치 (켜지면 주황)
 * - Info: ⓘ 위에 마우스를 올리면 설명이 뜬다
 * - Group: 작은 제목 + 둥근 카드. 안의 Row는 얇은 선으로 나뉜다
 * - Row: 색 아이콘 · 이름 · ⓘ · 오른쪽 조작
 * - Choice: 여럿 중 하나를 고르는 줄 (왼쪽 동그라미, 고르면 주황)
 */
import type { ReactNode } from "react";

/** 묶음마다 쓰는 아이콘 색 (부드러운 몇 가지만) */
export type IconTone = "blue" | "teal" | "orange" | "purple" | "green" | "red" | "gray";

export type IconName =
  | "theme"
  | "line"
  | "hint"
  | "quote"
  | "pen"
  | "person"
  | "contact"
  | "place"
  | "number"
  | "enter"
  | "keyboard"
  | "command"
  | "clock"
  | "backup"
  | "open"
  | "trash"
  | "undo"
  | "warning"
  | "cover"
  | "watermark"
  | "export"
  | "package";

const PATHS: Record<IconName, ReactNode> = {
  theme: (
    <>
      <circle cx="8" cy="8" r="5.2" />
      <path d="M8 2.8v10.4A5.2 5.2 0 0 0 8 2.8z" fill="currentColor" />
    </>
  ),
  line: <path d="M3 5h10M3 8h10M3 11h6" />,
  hint: (
    <>
      <path d="M6 12.5h4M6.5 14h3" />
      <path d="M8 2.5a3.8 3.8 0 0 0-2.2 6.9c.4.3.7.8.7 1.3v.3h3v-.3c0-.5.3-1 .7-1.3A3.8 3.8 0 0 0 8 2.5z" />
    </>
  ),
  quote: <path d="M4.5 3h7A1.5 1.5 0 0 1 13 4.5v4.5a1.5 1.5 0 0 1-1.5 1.5H7.5L5 12.8v-2.3h-.5A1.5 1.5 0 0 1 3 9V4.5A1.5 1.5 0 0 1 4.5 3z" />,
  pen: <path d="M3 13l.6-2.6L10.5 3.5l2 2-6.9 6.9L3 13zM9.3 4.7l2 2" />,
  person: (
    <>
      <circle cx="8" cy="5.5" r="2.5" />
      <path d="M3.2 13.5c.6-2.4 2.5-3.8 4.8-3.8s4.2 1.4 4.8 3.8" />
    </>
  ),
  contact: (
    <>
      <rect x="2.5" y="4" width="11" height="8" rx="1.3" />
      <path d="M3 4.8l5 3.7 5-3.7" />
    </>
  ),
  place: (
    <>
      <path d="M8 14s4.5-4.2 4.5-7.5a4.5 4.5 0 0 0-9 0C3.5 9.8 8 14 8 14z" />
      <circle cx="8" cy="6.5" r="1.5" />
    </>
  ),
  number: <path d="M6 2.5l-1.5 11M11.5 2.5L10 13.5M3 6h10.5M2.5 10H13" />,
  enter: <path d="M12.5 3.5v4.5a1.5 1.5 0 0 1-1.5 1.5H4M6.5 7l-2.5 2.5L6.5 12" />,
  keyboard: (
    <>
      <rect x="1.8" y="4" width="12.4" height="8" rx="1.3" />
      <path d="M4.5 6.5h.01M7 6.5h.01M9.5 6.5h.01M12 6.5h.01M5 9.5h6" />
    </>
  ),
  command: (
    <path d="M6 6V4.5a1.5 1.5 0 1 0-1.5 1.5H11.5A1.5 1.5 0 1 0 10 4.5v7A1.5 1.5 0 1 0 11.5 10h-7A1.5 1.5 0 1 0 6 11.5V6zM6 6h4v4H6z" />
  ),
  clock: (
    <>
      <circle cx="8" cy="8" r="5.5" />
      <path d="M8 4.8V8l2.2 1.4" />
    </>
  ),
  backup: (
    <>
      <path d="M2.8 6.5A5.3 5.3 0 1 1 3 10" />
      <path d="M2.5 3.5v3h3M8 5.2V8l2 1.2" />
    </>
  ),
  open: (
    <>
      <path d="M2.5 5V12a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1V6.5a1 1 0 0 0-1-1H8L6.5 4H3.5a1 1 0 0 0-1 1z" />
    </>
  ),
  package: (
    <>
      <path d="M8 2.2l5.3 2.6v6.4L8 13.8l-5.3-2.6V4.8L8 2.2z" />
      <path d="M2.7 4.8L8 7.4l5.3-2.6M8 7.4v6.4" />
    </>
  ),
  trash: <path d="M2.5 4.5h11M6 4.5V3h4v1.5M4 4.5l.7 9h6.6l.7-9M6.7 7v4.5M9.3 7v4.5" />,
  undo: <path d="M4.5 6.5h5.5a3 3 0 0 1 0 6H6M6.5 4l-2.5 2.5L6.5 9" />,
  warning: <path d="M8 2.8l5.8 10H2.2L8 2.8zM8 7v2.6M8 11.3h.01" />,
  cover: (
    <>
      <rect x="3.5" y="2" width="9" height="12" rx="1" />
      <path d="M5.8 6h4.4M6.5 8.3h3" />
    </>
  ),
  watermark: <path d="M8 2.5S4 7 4 9.5a4 4 0 0 0 8 0C12 7 8 2.5 8 2.5z" />,
  export: <path d="M8 2.5v7.5M5 5.5l3-3 3 3M3.5 9.5v3a1 1 0 0 0 1 1h7a1 1 0 0 0 1-1v-3" />,
};

/** 색 바탕의 작은 아이콘 */
export function SettingsIcon({ name, tone }: { name: IconName; tone: IconTone }) {
  return (
    <span className={`settings-icon tone-${tone}`} aria-hidden="true">
      <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        {PATHS[name]}
      </svg>
    </span>
  );
}

/** 문장이 끝날 때마다 줄을 바꾼다 (ⓘ 설명) */
export function breakSentences(text: string): string {
  return text.replace(/([.!?])\s+/g, "$1\n");
}

/** ⓘ: 마우스를 올리거나 키보드로 고르면 설명이 뜬다 */
export function Info({ text }: { text: string }) {
  return (
    <span className="settings-info" tabIndex={0} role="note" aria-label={text} data-tip={breakSentences(text)}>
      i
    </span>
  );
}

/** 켜고 끄는 스위치 */
export function Switch({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      className={checked ? "settings-switch on" : "settings-switch"}
      onClick={() => onChange(!checked)}
    >
      <span className="settings-switch-knob" />
    </button>
  );
}

/** 작은 제목 + 둥근 카드 */
export function Group({ title, info, children, footer }: { title?: ReactNode; info?: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <section className="settings-group">
      {title && (
        <h3 className="settings-group-title">
          {title}
          {info && <Info text={info} />}
        </h3>
      )}
      <div className="settings-card">{children}</div>
      {footer && <div className="settings-group-footer">{footer}</div>}
    </section>
  );
}

/** 카드 안의 한 줄. children은 오른쪽 조작(스위치, 목록, 버튼 등). below는 줄 아래에 넓게 놓을 것(글 입력 칸 등) */
export function Row({
  icon,
  tone,
  label,
  info,
  sub,
  children,
  below,
  danger,
}: {
  icon?: IconName;
  tone?: IconTone;
  label: ReactNode;
  info?: string;
  /** 이름 아래 작고 연한 설명 */
  sub?: ReactNode;
  children?: ReactNode;
  below?: ReactNode;
  danger?: boolean;
}) {
  return (
    <div className={`settings-row${danger ? " danger" : ""}${below ? " has-below" : ""}${icon && tone ? " has-icon" : ""}`}>
      <div className="settings-row-main">
        {icon && tone && <SettingsIcon name={icon} tone={tone} />}
        <span className="settings-row-text">
          <span className="settings-row-label">
            {label}
            {info && <Info text={info} />}
          </span>
          {sub && <span className="settings-row-sub">{sub}</span>}
        </span>
        {children !== undefined && <div className="settings-row-control">{children}</div>}
      </div>
      {below && <div className="settings-row-below">{below}</div>}
    </div>
  );
}

/** 오른쪽에 붙는 펼침 목록 (맥 팝업 버튼 모양) */
export function Popup<T extends string | number>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (next: T) => void;
  label: string;
}) {
  return (
    <select
      className="settings-popup"
      aria-label={label}
      value={String(value)}
      onChange={(e) => {
        const found = options.find((o) => String(o.value) === e.target.value);
        if (found) onChange(found.value);
      }}
    >
      {options.map((o) => (
        <option key={String(o.value)} value={String(o.value)}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

/** 여럿 중 하나를 고르는 카드 줄. 줄 어디를 눌러도 고른다 */
export function Choice({ checked, onSelect, children }: { checked: boolean; onSelect: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={checked}
      className={checked ? "settings-row settings-choice on" : "settings-row settings-choice"}
      onClick={onSelect}
    >
      <span className="settings-row-main">
        <span className="settings-radio" aria-hidden="true" />
        <span className="settings-row-text">
          <span className="settings-row-label">{children}</span>
        </span>
      </span>
    </button>
  );
}
