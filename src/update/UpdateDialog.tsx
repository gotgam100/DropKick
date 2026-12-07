/**
 * 새 버전 알림 창 (맥 기본 알림 대신 앱의 다른 대화상자와 같은 모양).
 * "달라진 점"은 release-notes/<버전>.md에서 제목과 항목을 뽑아 카드에 보여 준다.
 * "지금 설치"를 누르면 같은 창 안에서 받는 정도를 보여 주고, 끝나면 앱이 다시 시작된다.
 */
import { useEffect } from "react";
import { Group } from "../settings/settingsUi";
import type { ReleaseNotes } from "./releaseNotes";

/** 설치 진행: null = 아직, 0~100 = 받는 중(모르면 -1), "done" = 설치 끝 */
export type UpdateProgress = null | number | "done";

type Props = {
  version: string;
  currentVersion: string;
  notes: ReleaseNotes;
  progress: UpdateProgress;
  onInstall: () => void;
  onLater: () => void;
};

export function UpdateDialog({ version, currentVersion, notes, progress, onInstall, onLater }: Props) {
  const installing = progress !== null;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !installing) onLater();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [installing, onLater]);

  const hasNotes = notes.title || notes.items.length > 0;
  const percent = typeof progress === "number" && progress >= 0 ? progress : null;

  return (
    <div className="dialog-backdrop">
      <div className="dialog settings-mac-lite update-dialog" role="dialog" aria-label="드롭킥(DropKick) 업데이트">
        <h2>드롭킥(DropKick) 업데이트</h2>
        <p className="update-lead">
          <span>
            두둥! 새 버전 <strong className="update-version">{version}</strong>이(가) 있습니다.
          </span>
          <span className="update-current">지금 {currentVersion}</span>
        </p>

        {hasNotes && (
          <div className="dialog-groups">
            <Group title="달라진 점">
              <div className="update-notes">
                {notes.title && <p className="update-notes-title">{notes.title}</p>}
                {notes.items.length > 0 && (
                  <ul className="update-notes-list">
                    {notes.items.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                )}
              </div>
            </Group>
          </div>
        )}

        {installing ? (
          <div className="update-progress" role="status">
            <div className="update-progress-bar">
              <div
                className={percent === null && progress !== "done" ? "update-progress-fill indeterminate" : "update-progress-fill"}
                style={{ width: progress === "done" ? "100%" : percent !== null ? `${percent}%` : undefined }}
              />
            </div>
            <span className="update-progress-text">
              {progress === "done" ? "설치했습니다. 다시 시작합니다…" : percent !== null ? `받는 중… ${percent}%` : "받는 중…"}
            </span>
          </div>
        ) : (
          <>
            <p className="update-question">지금 설치할까요? 설치하면 재시작됩니다.</p>
            <div className="dialog-actions">
              <button type="button" onClick={onLater}>
                나중에
              </button>
              <button type="button" className="primary" onClick={onInstall} autoFocus>
                지금 설치
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
