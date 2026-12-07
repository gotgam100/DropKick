/**
 * 프로젝트 휴지통 (사이드바 맨 아래)
 *
 * 지운 문서·폴더·스크립트는 바로 없어지지 않고 여기로 온다. 내용(글)도 함께 project.json의 trash에 담아 두어,
 * 저장한 뒤에도 "되살리기"로 원래 폴더에 다시 넣을 수 있다. (실제 파일은 전처럼 저장할 때 맥 휴지통으로 간다)
 * 스크립트는 그 스크립트의 메모·수정고·스크립트 설정도 함께 담고, 수정고 폴더는 휴지통을 비울 때 맥 휴지통으로 보낸다.
 * 수정고 하나만 버려도 여기로 온다(kind "revision"): 트리 항목이 아니라 되살리면 수정고 목록으로 돌아간다.
 */
import type { ScriptNote } from "../editor/notes";
import { parseNotes } from "../editor/notes";
import type { DocNode, ProjectNode, RevisionMeta } from "./model";
import { parseScriptSettings, type ScriptSettings } from "./scriptSettings";
import { findNode, uniqueName } from "./tree";
import type { ViewPosition } from "./viewPositions";

export type TrashItem = {
  /** "revision"이면 수정고 하나 (node는 이름 표시용, 수정고 정보는 revisions[0]) */
  kind?: "revision";
  /** 지운 항목(문서·폴더·스크립트). 안의 문서 file은 비워 둔다: 되살릴 때 새 자리에 맞춰 다시 정한다 */
  node: ProjectNode;
  /** 원래 있던 폴더 (null이면 맨 위) */
  parentId: string | null;
  /** 원래 폴더 안의 순서 */
  index: number;
  /** 지운 시각 (ISO) */
  deletedAt: string;
  /** 문서 id → 내용 */
  texts: Record<string, string>;
  /** 스크립트를 지웠을 때 함께 담는 것 */
  notes?: ScriptNote[];
  revisions?: RevisionMeta[];
  scriptSettings?: ScriptSettings;
  viewPosition?: ViewPosition;
};

/** 휴지통 자동 비우기: 0이면 직접 비울 때까지 보관 */
export type TrashAutoEmptyDays = 0 | 7 | 30;
export const TRASH_AUTO_EMPTY_CHOICES: TrashAutoEmptyDays[] = [0, 7, 30];

const DAY = 24 * 60 * 60 * 1000;

function docsIn(node: ProjectNode): DocNode[] {
  if (node.type === "divider") return [];
  if (node.type !== "folder") return [node];
  return node.children.flatMap(docsIn);
}

/** 안의 문서 file을 모두 비운다 (휴지통에 담을 때) */
function clearFiles(node: ProjectNode): ProjectNode {
  if (node.type === "divider") return node;
  if (node.type === "folder") return { ...node, children: node.children.map(clearFiles) };
  return { ...node, file: "" };
}

/** 트리에서 id 항목의 부모 폴더 id와 그 안의 순서 */
export function locate(tree: ProjectNode[], id: string, parentId: string | null = null): { parentId: string | null; index: number } | null {
  for (let i = 0; i < tree.length; i++) {
    const node = tree[i];
    if (node.id === id) return { parentId, index: i };
    if (node.type === "folder") {
      const found = locate(node.children, id, node.id);
      if (found) return found;
    }
  }
  return null;
}

/** 휴지통에 담을 항목을 만든다. (트리에서 빼는 일은 부르는 쪽이 한다) */
export function makeTrashItem(
  tree: ProjectNode[],
  node: ProjectNode,
  texts: ReadonlyMap<string, string>,
  now: Date,
  extra: Pick<TrashItem, "notes" | "revisions" | "scriptSettings" | "viewPosition"> = {},
): TrashItem {
  const where = locate(tree, node.id) ?? { parentId: null, index: tree.length };
  const contents: Record<string, string> = {};
  for (const doc of docsIn(node)) contents[doc.id] = texts.get(doc.id) ?? "";
  return {
    node: clearFiles(node),
    parentId: where.parentId,
    index: where.index,
    deletedAt: now.toISOString(),
    texts: contents,
    ...(extra.notes && extra.notes.length > 0 ? { notes: extra.notes } : {}),
    ...(extra.revisions && extra.revisions.length > 0 ? { revisions: extra.revisions } : {}),
    ...(extra.scriptSettings ? { scriptSettings: extra.scriptSettings } : {}),
    ...(extra.viewPosition ? { viewPosition: extra.viewPosition } : {}),
  };
}

/** 수정고 하나를 휴지통에 담는다. 수정고 폴더는 그대로 두었다가 휴지통을 비울 때 맥 휴지통으로 보낸다. */
export function makeRevisionTrashItem(meta: RevisionMeta, now: Date): TrashItem {
  return {
    kind: "revision",
    node: { id: meta.id, type: "memo", name: meta.name, file: "" },
    parentId: null,
    index: 0,
    deletedAt: now.toISOString(),
    texts: {},
    revisions: [meta],
  };
}

/** 수정고 하나를 담은 휴지통 항목인지 */
export function isRevisionTrash(item: TrashItem): boolean {
  return item.kind === "revision";
}

/** 휴지통 항목 안의 문서들 (폴더면 안의 문서 모두) */
export function trashDocs(item: TrashItem): DocNode[] {
  if (item.kind === "revision") return [];
  return docsIn(item.node);
}

/** 며칠 지난 항목을 골라낸다. days가 0이면 아무것도 비우지 않는다. */
export function expiredTrash(trash: readonly TrashItem[], days: number, now: Date): { keep: TrashItem[]; expired: TrashItem[] } {
  if (!days) return { keep: [...trash], expired: [] };
  const limit = now.getTime() - days * DAY;
  const keep: TrashItem[] = [];
  const expired: TrashItem[] = [];
  for (const item of trash) {
    const at = Date.parse(item.deletedAt);
    (Number.isFinite(at) && at <= limit ? expired : keep).push(item);
  }
  return { keep, expired };
}

/** 자동 비우기까지 남은 날 (0이면 오늘 비워짐). days가 0이면 null */
export function daysLeft(item: TrashItem, days: number, now: Date): number | null {
  if (!days) return null;
  const at = Date.parse(item.deletedAt);
  if (!Number.isFinite(at)) return 0;
  return Math.max(0, Math.ceil((at + days * DAY - now.getTime()) / DAY));
}

/**
 * 휴지통 항목을 트리에 되돌려 넣는다. 원래 폴더가 남아 있으면 그 자리에, 없으면 맨 위 끝에 넣는다.
 * 같은 폴더에 같은 이름이 있으면 뒤에 2, 3…을 붙인다.
 */
export function restoreTrashItem(tree: ProjectNode[], item: TrashItem): { tree: ProjectNode[]; node: ProjectNode } {
  const parent = item.parentId ? findNode(tree, item.parentId) : null;
  const inFolder = parent?.type === "folder" ? parent : null;
  const siblings = inFolder ? inFolder.children : tree;
  const isFolder = item.node.type === "folder";
  const scope = item.node.type === "folder" || item.node.type === "divider" ? undefined : item.node.scriptId;
  const name = uniqueName(siblings, item.node.name, undefined, scope, isFolder);
  const node = { ...item.node, name } as ProjectNode;
  const index = inFolder ? Math.min(item.index, siblings.length) : item.parentId ? siblings.length : Math.min(item.index, siblings.length);
  const placed = [...siblings.slice(0, index), node, ...siblings.slice(index)];
  if (!inFolder) return { tree: placed, node };
  const put = (nodes: ProjectNode[]): ProjectNode[] =>
    nodes.map((n) => (n.id === inFolder.id ? { ...inFolder, children: placed } : n.type === "folder" ? { ...n, children: put(n.children) } : n));
  return { tree: put(tree), node };
}

function settingsOf(id: string, value: unknown): { scriptSettings?: ScriptSettings } {
  if (!value || typeof value !== "object") return {};
  const parsed = parseScriptSettings({ [id]: value }, new Set([id]))[id];
  return parsed ? { scriptSettings: parsed } : {};
}

// ---------- project.json 읽기 ----------

function parseTrashNode(value: unknown, ids: Set<string>): ProjectNode | null {
  if (!value || typeof value !== "object") return null;
  const n = value as Record<string, unknown>;
  if (typeof n.id !== "string" || !n.id || ids.has(n.id) || typeof n.name !== "string") return null;
  ids.add(n.id);
  const icon = typeof n.icon === "string" && n.icon.trim() ? n.icon.trim() : undefined;
  const scriptId = typeof n.scriptId === "string" && n.scriptId ? n.scriptId : undefined;
  if (n.type === "folder") {
    if (!Array.isArray(n.children)) return null;
    const children: ProjectNode[] = [];
    for (const child of n.children) {
      const parsed = parseTrashNode(child, ids);
      if (!parsed) return null;
      children.push(parsed);
    }
    return { id: n.id, type: "folder", name: n.name, children, ...(icon ? { icon } : {}), ...(scriptId ? { scriptId } : {}) };
  }
  if (n.type === "divider") return { id: n.id, type: "divider", name: n.name };
  if (n.type !== "script" && n.type !== "memo" && n.type !== "character" && n.type !== "synopsis" && n.type !== "structure") return null;
  return {
    id: n.id,
    type: n.type,
    name: n.name,
    file: "",
    ...(icon ? { icon } : {}),
    ...(scriptId && n.type !== "script" ? { scriptId } : {}),
  };
}

/**
 * project.json의 trash를 읽는다. 지금 트리와 id가 겹치거나 형식이 잘못된 항목은 버린다.
 * (scriptIds: 지금 있는 스크립트. 없는 스크립트를 가리키는 "전용" 표시는 공통으로 되돌린다)
 */
export function parseTrash(value: unknown, treeIds: ReadonlySet<string>, scriptIds: ReadonlySet<string>): TrashItem[] {
  if (!Array.isArray(value)) return [];
  const ids = new Set(treeIds);
  const items: TrashItem[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== "object") continue;
    const r = raw as Record<string, unknown>;
    const trial = new Set(ids);
    const node = parseTrashNode(r.node, trial);
    if (!node || node.type === "divider") continue;
    if (typeof r.deletedAt !== "string") continue;
    for (const id of trial) ids.add(id);
    const texts: Record<string, string> = {};
    if (r.texts && typeof r.texts === "object") {
      for (const [id, text] of Object.entries(r.texts as Record<string, unknown>)) if (typeof text === "string") texts[id] = text;
    }
    const revisions = Array.isArray(r.revisions)
      ? (r.revisions as Record<string, unknown>[]).filter(
          (v): v is RevisionMeta =>
            Boolean(v) &&
            typeof v.id === "string" &&
            typeof v.name === "string" &&
            typeof v.createdAt === "string" &&
            typeof v.dir === "string" &&
            v.dir.startsWith(".dropkick-revisions/") &&
            !v.dir.includes(".."),
        ).map((v) => ({ ...v, note: typeof v.note === "string" ? v.note : "" }))
      : [];
    const notes = parseNotes(r.notes);
    const pos = r.viewPosition as Record<string, unknown> | undefined;
    const viewPosition =
      pos && typeof pos.caret === "number" && typeof pos.top === "number" ? { caret: pos.caret, top: pos.top } : undefined;
    const fixScope = (n: ProjectNode): ProjectNode => {
      const base = n.scriptId && !scriptIds.has(n.scriptId) ? (({ scriptId: _drop, ...rest }) => rest as ProjectNode)(n) : n;
      return base.type === "folder" ? { ...base, children: base.children.map(fixScope) } : base;
    };
    const isRevision = r.kind === "revision";
    if (isRevision && revisions.length !== 1) continue;
    items.push({
      ...(isRevision ? { kind: "revision" as const } : {}),
      node: fixScope(node),
      parentId: typeof r.parentId === "string" ? r.parentId : null,
      index: typeof r.index === "number" && r.index >= 0 ? Math.floor(r.index) : 0,
      deletedAt: r.deletedAt,
      texts,
      ...(notes.length > 0 ? { notes } : {}),
      ...(revisions.length > 0 ? { revisions } : {}),
      ...(settingsOf(node.id, r.scriptSettings)),
      ...(viewPosition ? { viewPosition } : {}),
    });
  }
  return items;
}
