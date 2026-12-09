/**
 * 프로젝트를 둘 폴더.
 * - 기본 저장 위치(설정 → 저장): 설정한 폴더, 없으면 iCloud Drive의 DropKick 폴더, iCloud를 안 쓰면 맥의 문서 폴더.
 * - iCloud Drive › DropKick: 맥·아이패드·아이폰이 같은 프로젝트를 함께 쓰는 곳 (src-tauri/src/cloud.rs)
 * - 이 기기 폴더: 아이패드·아이폰의 파일 앱 "나의 iPad › DropKick" (iCloud를 안 쓸 때)
 */
import { invoke } from "@tauri-apps/api/core";
import { loadSettings } from "../settings/settings";
import { IS_TOUCH_DEVICE } from "../platform";

/** 폴더와 파일 이름을 잇는다 (폴더 끝의 / 는 하나만) */
export function joinFolder(folder: string, name: string): string {
  return folder ? `${folder.replace(/\/+$/, "")}/${name}` : name;
}

/** 맥의 문서 폴더 (앱 밖 미리보기 등에서 못 찾으면 빈 글) */
export async function documentsFolder(): Promise<string> {
  try {
    const { documentDir } = await import("@tauri-apps/api/path");
    return await documentDir();
  } catch {
    return "";
  }
}

let cloudCache: Promise<string> | null = null;

/** iCloud Drive의 DropKick 폴더. iCloud를 못 쓰면 빈 글. (한 번 찾으면 기억) */
export function cloudFolder(): Promise<string> {
  if (!cloudCache) {
    cloudCache = invoke<string>("cloud_folder").catch(() => "");
    // 못 찾았으면 다음에 다시 찾아본다 (iCloud에 늦게 로그인한 경우)
    void cloudCache.then((p) => {
      if (!p) cloudCache = null;
    });
  }
  return cloudCache;
}

/** 아이패드·아이폰에서 이 기기에만 저장하는 폴더 (맥에서는 빈 글) */
export function deviceFolder(): Promise<string> {
  return invoke<string>("device_folder").catch(() => "");
}

/** 설정이 비어 있을 때 쓰는 기본 폴더: iCloud Drive › DropKick, 없으면 문서 폴더(아이패드는 이 기기 폴더) */
export async function automaticProjectFolder(): Promise<string> {
  const cloud = await cloudFolder();
  if (cloud) return cloud;
  return IS_TOUCH_DEVICE ? deviceFolder() : documentsFolder();
}

/** 아이패드·아이폰 설정값: "이 기기에만" (앱 폴더 경로는 다시 설치하면 바뀌어서 경로 대신 이 표시를 저장한다) */
export const DEVICE_FOLDER_SETTING = "@device";

/** 지금 쓸 기본 저장 위치 */
export async function defaultProjectFolder(): Promise<string> {
  const chosen = loadSettings().projectFolder;
  if (chosen === DEVICE_FOLDER_SETTING) return (await deviceFolder()) || (await automaticProjectFolder());
  return (await isOldDefault(chosen)) ? automaticProjectFolder() : chosen;
}

/** 예전 기본값(맥의 문서 폴더)을 고른 채로 남아 있으면 새 기본값(iCloud › DropKick)으로 본다 */
export async function isOldDefault(chosen: string): Promise<boolean> {
  if (!chosen) return true;
  const docs = await documentsFolder();
  return !!docs && chosen.replace(/\/+$/, "") === docs.replace(/\/+$/, "");
}

/** 화면에 보일 폴더 이름: iCloud 폴더는 "iCloud Drive › DropKick"으로 */
export function folderLabel(path: string, cloud: string): string {
  if (cloud && path.replace(/\/+$/, "") === cloud.replace(/\/+$/, "")) return "iCloud Drive › DropKick";
  return path;
}

/**
 * 안내 창에 보일 프로젝트 위치: iCloud 안이면 "iCloud Drive › DropKick › 제목.dropkick",
 * 이 기기 폴더 안이면 "나의 iPad › DropKick › …", 맥 홈 폴더는 "~/…"로 줄인다.
 */
export function projectPathLabel(path: string, cloud: string, device = "", deviceName = "이 기기"): string {
  const under = (base: string, label: string) =>
    `${label} › ${path.slice(base.replace(/\/+$/, "").length + 1).split("/").filter(Boolean).join(" › ")}`;
  if (isInFolder(path, cloud)) return under(cloud, "iCloud Drive › DropKick");
  if (isInFolder(path, device)) return under(device, `${deviceName} › DropKick`);
  return path.replace(/^\/Users\/[^/]+\//, "~/");
}

/** path가 folder 안에 있는지 (iCloud 폴더에 있는 프로젝트인지 알 때) */
export function isInFolder(path: string | null | undefined, folder: string): boolean {
  if (!path || !folder) return false;
  const base = folder.replace(/\/+$/, "");
  return path.startsWith(`${base}/`);
}
