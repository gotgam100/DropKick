import { useEffect, useState } from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { getVersion } from "@tauri-apps/api/app";

type Props = {
  onClose: () => void;
  /** 헤더 오른쪽 "DropKick!"을 눌러 열었으면 잠깐 흔들며 나타난다 */
  shake?: boolean;
};

const GITHUB_RELEASES_URL = "https://github.com/gotgam100/DropKick";
/** 앱스토어의 개발자 페이지: iOS 앱과 macOS 앱이 함께 나온다. */
const OTHER_APPS_URL = "https://apps.apple.com/kr/developer/seunghwa-baek/id1892791489";

export function AboutDialog({ onClose, shake = false }: Props) {
  // 설치된 앱의 실제 버전을 보여 준다 (버전을 올려도 이 파일은 고치지 않아도 된다)
  const [version, setVersion] = useState("0.7.2");
  useEffect(() => {
    if (isTauri()) getVersion().then(setVersion).catch(() => {});
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const openLink = async (url: string) => {
    try {
      if (isTauri()) {
        // iOS에서는 opener 플러그인이 main 스레드 밖에서 링크를 열어서, 앱의 open_external 명령(lib.rs)으로 연다
        await invoke("open_external", { url });
      } else {
        window.open(url, "_blank", "noopener,noreferrer");
      }
    } catch {
      window.open(url, "_blank", "noopener,noreferrer");
    }
  };

  return (
    <div className="dialog-backdrop" onMouseDown={onClose}>
      <div
        className={`dialog about-dialog${shake ? " about-shake" : ""}`}
        role="dialog"
        aria-label="DropKick 정보"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <img
          src="/app-icon.png"
          alt="DropKick 아이콘"
          className="about-app-icon"
          width={76}
          height={76}
        />
        <h2 className="about-app-title">DropKick</h2>
        <p className="about-app-version">버전 {version}</p>

        <div className="about-spacer" />

        <button
          type="button"
          className="about-github-btn"
          onClick={() => openLink(GITHUB_RELEASES_URL)}
        >
          프로그램 정보
        </button>
        <button type="button" className="about-other-apps" onClick={() => openLink(OTHER_APPS_URL)}>
          개발자의 다른 앱
        </button>

        <div className="about-spacer" />

        <p className="about-copyright">© 2026 DropKick. All rights reserved.</p>

        <div className="about-close-row">
          <button type="button" onClick={onClose}>
            닫기
          </button>
        </div>
      </div>
    </div>
  );
}
