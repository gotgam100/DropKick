/**
 * 아이패드·아이폰: 만든 파일(PDF·Word)을 내보낸다.
 *
 * 맥처럼 저장 창에서 경로를 받아 쓰는 방식은 iOS에서 동작하지 않는다(저장 창이 돌려주는 주소 모양이 달라 빈 파일만 남음).
 * 그래서 ① 먼저 앱의 문서 폴더에 저장하고(파일 앱 "나의 iPad › DropKick"에 보임, Rust `save_export`)
 * ② 카드를 띄워 어디에 저장됐는지 알려 주고, 메일·AirDrop 등으로 보내고 싶으면 "공유…"로 공유 시트를 연다.
 *
 * 공유 시트(navigator.share)는 사용자가 방금 누른 동작 안에서만 열 수 있다. 파일을 만드는 데 시간이 걸려
 * 그 사이 "방금 누름"이 사라지므로, 카드의 "공유…" 버튼을 누를 때 연다.
 */

import { invoke } from "@tauri-apps/api/core";
import { IS_IPHONE } from "../platform";

/** 공유 시트로 파일 하나를 넘길 수 있는지 */
export function canShareFiles(): boolean {
  if (typeof navigator === "undefined" || typeof navigator.share !== "function") return false;
  try {
    const probe = new File([new Uint8Array(1)], "a.pdf", { type: "application/pdf" });
    return typeof navigator.canShare !== "function" || navigator.canShare({ files: [probe] });
  } catch {
    return false;
  }
}

/** 파일 앱에서 보이는 저장 위치 이름 */
export function exportFolderLabel(iphone = IS_IPHONE): string {
  return `파일 앱 › ${iphone ? "나의 iPhone" : "나의 iPad"} › DropKick`;
}

/** 앱 문서 폴더에 저장하고 카드를 띄운다. 카드를 닫으면 끝난다. 저장에 실패하면 오류를 던진다. */
export async function saveExportOnDevice(bytes: Uint8Array, fileName: string, mime: string, kind: string): Promise<void> {
  const saved = await invoke<string>("save_export", bytes, { headers: { name: encodeURIComponent(fileName) } });
  await showExportCard(bytes, saved, mime, kind);
}

function showExportCard(bytes: Uint8Array, fileName: string, mime: string, kind: string): Promise<void> {
  return new Promise((resolve) => {
    const share = canShareFiles();
    const backdrop = document.createElement("div");
    backdrop.className = "share-card-backdrop";
    backdrop.innerHTML = `
      <div class="share-card" role="dialog" aria-modal="true">
        <div class="share-card-title"></div>
        <div class="share-card-name"></div>
        <p class="share-card-hint"></p>
        <div class="share-card-buttons">
          ${share ? '<button type="button" class="share-card-share-btn">공유…</button>' : ""}
          <button type="button" class="share-card-ok">확인</button>
        </div>
      </div>`;
    backdrop.querySelector(".share-card-title")!.textContent = `${kind}를 저장했어요`;
    backdrop.querySelector(".share-card-name")!.textContent = fileName;
    const hint = backdrop.querySelector(".share-card-hint")!;
    hint.textContent = `${exportFolderLabel()} 폴더에 있어요.${share ? " 메일·AirDrop 등으로 보내려면 공유를 누르세요." : ""}`;
    const close = () => {
      backdrop.remove();
      resolve();
    };
    backdrop.querySelector<HTMLButtonElement>(".share-card-ok")!.onclick = close;
    const shareButton = backdrop.querySelector<HTMLButtonElement>(".share-card-share-btn");
    if (shareButton) {
      const file = new File([bytes as BlobPart], fileName, { type: mime });
      shareButton.onclick = () => {
        // 누른 바로 그 순간에 연다 (앞에 await를 두지 않는다)
        navigator
          .share({ files: [file] })
          .then(close)
          .catch((error: unknown) => {
            // 공유 시트에서 취소하면 카드는 그대로 두어 다시 누를 수 있게 한다
            if (error instanceof DOMException && error.name === "AbortError") return;
            hint.textContent = `공유 시트를 열지 못했어요. 파일은 ${exportFolderLabel()} 폴더에 저장되어 있어요.`;
          });
      };
    }
    document.body.appendChild(backdrop);
  });
}
