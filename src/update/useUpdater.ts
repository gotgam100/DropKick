/**
 * 자동 업데이트 (Tauri 업데이트 기능)
 *
 * - 앱을 켜고 잠시 뒤, 그리고 메뉴 "업데이트 확인…"에서 새 버전을 확인한다.
 * - 새 버전 정보는 공개 저장소 gotgam100/DropKick의 최신 Release(latest.json)에서 받는다.
 * - 받은 파일은 DropKick 업데이트 서명을 확인한 뒤에만 설치된다.
 * - 설치 전에 작업 중인 프로젝트를 저장(또는 저장 여부 질문)하고, 설치 후 앱을 다시 시작한다.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { isTauri } from "@tauri-apps/api/core";
import { getVersion } from "@tauri-apps/api/app";
import { listen } from "@tauri-apps/api/event";
import { message } from "@tauri-apps/plugin-dialog";
import { relaunch } from "@tauri-apps/plugin-process";
import { check, type Update } from "@tauri-apps/plugin-updater";
import { parseReleaseNotes, type ReleaseNotes } from "./releaseNotes";
import type { UpdateProgress } from "./UpdateDialog";
import { IS_TOUCH_DEVICE } from "../platform";

/** 새 버전 알림 창(UpdateDialog)에 보여 줄 것 */
export type UpdateOffer = { version: string; currentVersion: string; notes: ReleaseNotes };

const STARTUP_DELAY = 5000;

type Options = {
  /** 설치 전에 작업을 저장한다. 계속해도 되면 true */
  prepare: () => Promise<boolean>;
  /** 진행 상황 알림 (설치에 실패했을 때) */
  notify: (text: string | null) => void;
};

export function useUpdater({ prepare, notify }: Options) {
  const busyRef = useRef(false);
  const [offer, setOffer] = useState<UpdateOffer | null>(null);
  const [progress, setProgress] = useState<UpdateProgress>(null);
  const updateRef = useRef<Update | null>(null);
  const prepareRef = useRef(prepare);
  const notifyRef = useRef(notify);
  prepareRef.current = prepare;
  notifyRef.current = notify;

  /** 알림 창의 "지금 설치": 작업을 저장한 뒤 받고 설치하고 다시 시작한다. 진행은 창 안에 보인다. */
  const install = useCallback(async () => {
    const update = updateRef.current;
    if (!update) return;
    if (!(await prepareRef.current())) return;
    let total = 0;
    let received = 0;
    setProgress(-1);
    try {
      await update.downloadAndInstall((event) => {
        if (event.event === "Started") total = event.data.contentLength ?? 0;
        if (event.event === "Progress") {
          received += event.data.chunkLength;
          if (total > 0) setProgress(Math.min(100, Math.round((received / total) * 100)));
        }
        if (event.event === "Finished") setProgress("done");
      });
      setProgress("done");
      await relaunch();
    } catch (error) {
      setProgress(null);
      setOffer(null);
      updateRef.current = null;
      const detail = error instanceof Error ? error.message : String(error);
      await message(`업데이트를 설치하지 못했습니다. 잠시 뒤 다시 해 보세요.\n\n${detail}`, {
        title: "드롭킥(DropKick) 업데이트",
        kind: "warning",
      });
    }
  }, []);

  /** 알림 창의 "나중에" */
  const later = useCallback(() => {
    setOffer(null);
    setProgress(null);
    updateRef.current = null;
  }, []);

  /** 새 버전 확인. quiet면 새 버전이 없을 때나 확인에 실패했을 때 아무것도 띄우지 않는다. */
  const checkForUpdate = useCallback(
    async (quiet: boolean) => {
      // 아이패드·아이폰은 App Store가 업데이트한다 (iOS판에는 업데이트 기능을 넣지 않음)
      if (!isTauri() || IS_TOUCH_DEVICE || busyRef.current) return;
      busyRef.current = true;
      try {
        const update = await check();
        if (!update) {
          if (!quiet) {
            await message(`최신 버전을 쓰고 있습니다.\n(DropKick ${await getVersion()})`, {
              title: "업데이트 확인",
              kind: "info",
            });
          }
          return;
        }
        updateRef.current = update;
        setProgress(null);
        setOffer({ version: update.version, currentVersion: update.currentVersion, notes: parseReleaseNotes(update.body) });
      } catch (error) {
        notifyRef.current(null);
        if (!quiet) {
          const detail = error instanceof Error ? error.message : String(error);
          await message(`업데이트를 확인하지 못했습니다. 인터넷 연결을 확인해 주세요.\n\n${detail}`, {
            title: "업데이트 확인",
            kind: "warning",
          });
        }
      } finally {
        busyRef.current = false;
      }
    },
    [],
  );

  // 켜고 잠시 뒤 조용히 확인 (개발 중에는 하지 않는다)
  useEffect(() => {
    if (!isTauri() || IS_TOUCH_DEVICE || import.meta.env.DEV) return;
    const timer = setTimeout(() => checkForUpdate(true), STARTUP_DELAY);
    return () => clearTimeout(timer);
  }, [checkForUpdate]);

  // 메뉴 "업데이트 확인…"
  useEffect(() => {
    if (!isTauri()) return;
    let unlisten: (() => void) | undefined;
    let disposed = false;
    listen<string>("menu", (event) => {
      if (event.payload === "check_update") checkForUpdate(false);
    }).then((fn) => {
      if (disposed) fn();
      else unlisten = fn;
    });
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, [checkForUpdate]);

  // 개발 중에만: 브라우저 미리보기에서 창 모양을 볼 수 있게 (콘솔에서 __previewUpdate("0.8.2", "0.8.1", "제목\n- 항목", 42))
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const w = window as unknown as Record<string, unknown>;
    w.__previewUpdate = (version: string, current: string, body: string, shownProgress: UpdateProgress = null) => {
      setOffer({ version, currentVersion: current, notes: parseReleaseNotes(body) });
      setProgress(shownProgress);
    };
    return () => {
      delete w.__previewUpdate;
    };
  }, []);

  return { offer, progress, install, later };
}
