/**
 * 새 프로젝트를 저장할 때 처음 열리는 폴더 (설정 → 저장 "기본 저장 위치").
 * 설정이 비어 있으면 맥의 문서 폴더를 쓴다.
 */
import { loadSettings } from "../settings/settings";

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

/** 지금 쓸 기본 저장 위치: 설정한 폴더, 없으면 문서 폴더 */
export async function defaultProjectFolder(): Promise<string> {
  const chosen = loadSettings().projectFolder;
  return chosen || (await documentsFolder());
}
