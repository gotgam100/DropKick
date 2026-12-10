/**
 * 아이패드·아이폰의 프로젝트 저장·열기 창 (맥은 맥 기본 창을 쓴다).
 * - 열기: iCloud Drive › DropKick과 이 기기(나의 iPad › DropKick)의 프로젝트 목록. 누르면 연다.
 * - 저장: 이름과 저장할 곳(iCloud / 이 기기). 같은 이름이 있으면 뒤에 숫자를 붙인다.
 * useProject가 pickProject(projectPicker.ts)로 부르면 뜬다.
 */
import { invoke } from "@tauri-apps/api/core";
import { useEffect, useRef, useState } from "react";
import { cleanProjectName, uniqueProjectName } from "../project/cloudSync";
import { cloudFolder, DEVICE_FOLDER_SETTING, deviceFolder, joinFolder } from "../project/projectFolder";
import { loadSettings } from "../settings/settings";
import { IS_IPHONE } from "../platform";
import { Choice, Group, Row } from "../settings/settingsUi";
import { setProjectPicker, type PickRequest } from "./projectPicker";

type Entry = { name: string; path: string; modified: number };
type Place = "cloud" | "device";

const DEVICE_LABEL = IS_IPHONE ? "나의 iPhone › DropKick" : "나의 iPad › DropKick";

function when(ms: number): string {
  if (!ms) return "";
  const d = new Date(ms);
  const today = new Date();
  const sameDay = d.toDateString() === today.toDateString();
  const time = d.toLocaleTimeString("ko-KR", { hour: "numeric", minute: "2-digit" });
  return sameDay ? `오늘 ${time}` : `${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}. ${time}`;
}

export function ProjectFilesDialog() {
  const [request, setRequest] = useState<PickRequest | null>(null);
  const resolveRef = useRef<((path: string | null) => void) | null>(null);
  const [folders, setFolders] = useState<{ cloud: string; device: string }>({ cloud: "", device: "" });
  const [lists, setLists] = useState<{ cloud: Entry[]; device: Entry[] } | null>(null);
  const [name, setName] = useState("");
  const [place, setPlace] = useState<Place>("cloud");

  useEffect(() => {
    setProjectPicker(
      (next) =>
        new Promise((resolve) => {
          resolveRef.current?.(null);
          resolveRef.current = resolve;
          setRequest(next);
        }),
    );
    return () => setProjectPicker(null);
  }, []);

  // 창이 뜰 때마다 폴더와 목록을 새로 읽는다 (다른 기기에서 만든 프로젝트가 보이게)
  useEffect(() => {
    if (!request) return;
    let alive = true;
    setLists(null);
    if (request.mode === "save") setName(request.name);
    void (async () => {
      const [cloud, device] = await Promise.all([cloudFolder(), deviceFolder()]);
      const read = (folder: string) => (folder ? invoke<Entry[]>("list_projects", { folder }).catch(() => []) : Promise.resolve([]));
      const [cloudList, deviceList] = await Promise.all([read(cloud), read(device)]);
      if (!alive) return;
      setFolders({ cloud, device });
      setPlace(cloud && loadSettings().projectFolder !== DEVICE_FOLDER_SETTING ? "cloud" : "device");
      setLists({ cloud: cloudList, device: deviceList });
    })();
    return () => {
      alive = false;
    };
  }, [request]);

  if (!request) return null;

  const finish = (path: string | null) => {
    resolveRef.current?.(path);
    resolveRef.current = null;
    setRequest(null);
  };

  const saveTarget = (): string | null => {
    const folder = place === "cloud" ? folders.cloud : folders.device;
    if (!folder || !lists) return null;
    const existing = (place === "cloud" ? lists.cloud : lists.device).map((e) => e.name);
    return joinFolder(folder, `${uniqueProjectName(existing, cleanProjectName(name))}.dropkick`);
  };

  const listGroup = (title: string, entries: Entry[]) => (
    <Group title={title}>
      {entries.length === 0 ? (
        <Row label={<span className="muted">프로젝트가 없습니다</span>} />
      ) : (
        entries.map((e) => (
          <button key={e.path} type="button" className="settings-row project-pick-row" onClick={() => finish(e.path)}>
            <span className="settings-row-main">
              <span className="settings-row-text">
                <span className="settings-row-label">{e.name}</span>
                <span className="settings-row-sub">{when(e.modified)}</span>
              </span>
              <span className="project-pick-chevron" aria-hidden="true">
                ›
              </span>
            </span>
          </button>
        ))
      )}
    </Group>
  );

  return (
    <div className="dialog-backdrop" onMouseDown={() => finish(null)}>
      <form
        className="dialog settings-mac-lite project-files-dialog"
        role="dialog"
        aria-label={request.mode === "open" ? "프로젝트 열기" : request.title}
        onMouseDown={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          const target = saveTarget();
          if (target) finish(target);
        }}
      >
        <h2>{request.mode === "open" ? "프로젝트 열기" : request.title}</h2>
        <p className="dialog-hint">
          {request.mode === "open" ? "열 프로젝트를 누르세요." : "프로젝트 이름과 저장할 곳을 정해 주세요."}
        </p>
        <div className="dialog-groups">
          {!lists ? (
            <Group>
              <Row label={<span className="muted">불러오는 중…</span>} />
            </Group>
          ) : request.mode === "open" ? (
            <>
              {folders.cloud && listGroup("iCloud Drive › DropKick", lists.cloud)}
              {listGroup(`이 기기 (${DEVICE_LABEL})`, lists.device)}
            </>
          ) : (
            <>
              <Group>
                <Row label="이름">
                  <input
                    className="settings-input dialog-row-input"
                    aria-label="프로젝트 이름"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </Row>
              </Group>
              <Group title="저장할 곳">
                {folders.cloud && (
                  <Choice checked={place === "cloud"} onSelect={() => setPlace("cloud")}>
                    iCloud Drive › DropKick
                  </Choice>
                )}
                <Choice checked={place === "device"} onSelect={() => setPlace("device")}>
                  이 기기에만 ({DEVICE_LABEL})
                </Choice>
              </Group>
            </>
          )}
        </div>
        {lists && !folders.cloud && (
          <p className="dialog-hint dialog-hint-after">
            {request.mode === "open" ? "iCloud Drive를 쓸 수 없어서 이 기기의 프로젝트만 보여요." : "iCloud Drive를 쓸 수 없어서 이 기기에만 저장해요."} 맥과 함께 쓰려면 설정 앱 › Apple 계정 › iCloud에서 iCloud Drive를 켜 주세요.
          </p>
        )}
        <div className="dialog-actions">
          <button type="button" onClick={() => finish(null)}>
            취소
          </button>
          {request.mode === "save" && (
            <button type="submit" className="primary" disabled={!lists}>
              저장
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
