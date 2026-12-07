import { describe, expect, it } from "vitest";
import type { ProjectNode } from "./model";
import { parseManifest, serializeManifest, type ProjectManifest } from "./model";
import { daysLeft, expiredTrash, makeRevisionTrashItem, makeTrashItem, parseTrash, restoreTrashItem, trashDocs } from "./trash";

const tree: ProjectNode[] = [
  { id: "script-1", type: "script", name: "메인 스크립트", file: "메인 스크립트.fountain" },
  {
    id: "folder-1",
    type: "folder",
    name: "인물 설정",
    children: [
      { id: "char-1", type: "character", name: "민재", file: "인물 설정/민재.md" },
      { id: "char-2", type: "character", name: "지우", file: "인물 설정/지우.md" },
    ],
  },
];
const texts = new Map([
  ["char-1", "민재 설정"],
  ["char-2", "지우 설정"],
]);
const now = new Date("2026-12-01T00:00:00Z");

describe("휴지통", () => {
  it("담을 때 원래 폴더·순서와 내용을 기억하고, 파일 경로는 비운다", () => {
    const item = makeTrashItem(tree, (tree[1] as { children: ProjectNode[] }).children[1], texts, now);
    expect(item.parentId).toBe("folder-1");
    expect(item.index).toBe(1);
    expect(item.texts).toEqual({ "char-2": "지우 설정" });
    expect(item.node).toMatchObject({ id: "char-2", file: "" });
    expect(item.deletedAt).toBe(now.toISOString());
  });

  it("폴더를 담으면 안의 문서 내용도 모두 담는다", () => {
    const item = makeTrashItem(tree, tree[1], texts, now);
    expect(item.parentId).toBeNull();
    expect(item.texts).toEqual({ "char-1": "민재 설정", "char-2": "지우 설정" });
  });

  it("되살리면 원래 폴더의 원래 순서로 들어간다", () => {
    const item = makeTrashItem(tree, { id: "char-0", type: "character", name: "하늘", file: "" }, texts, now);
    item.parentId = "folder-1";
    item.index = 1;
    const { tree: next } = restoreTrashItem(tree, item);
    const folder = next[1] as { children: ProjectNode[] };
    expect(folder.children.map((n) => n.id)).toEqual(["char-1", "char-0", "char-2"]);
  });

  it("원래 폴더가 없으면 맨 위 끝에, 이름이 겹치면 뒤에 2를 붙인다", () => {
    const item = makeTrashItem(tree, { id: "char-9", type: "character", name: "민재", file: "" }, texts, now);
    item.parentId = "folder-1";
    const same = restoreTrashItem(tree, item);
    expect(same.node.name).toBe("민재 2");

    item.parentId = "folder-gone";
    const { tree: next, node } = restoreTrashItem(tree, item);
    expect(next[next.length - 1].id).toBe("char-9");
    expect(node.name).toBe("민재");
  });

  it("자동 비우기: 정한 날이 지난 항목만 골라내고, 0이면 계속 보관한다", () => {
    const old = { ...makeTrashItem(tree, tree[1], texts, new Date("2026-11-20T00:00:00Z")) };
    const fresh = { ...makeTrashItem(tree, tree[0], texts, new Date("2026-11-29T00:00:00Z")) };
    expect(expiredTrash([old, fresh], 7, now).expired).toEqual([old]);
    expect(expiredTrash([old, fresh], 30, now).expired).toEqual([]);
    expect(expiredTrash([old, fresh], 0, now).keep).toHaveLength(2);
    expect(daysLeft(fresh, 7, now)).toBe(5);
    expect(daysLeft(fresh, 0, now)).toBeNull();
  });

  it("project.json에 저장했다가 다시 읽어도 같다", () => {
    const manifest: ProjectManifest = {
      format: "dropkick-project",
      version: 1,
      title: "테스트",
      mainScript: "script-1",
      tree: [tree[0]],
      trash: [makeTrashItem(tree, tree[1], texts, now)],
    };
    const read = parseManifest(serializeManifest(manifest));
    expect(read.trash).toEqual(manifest.trash);
  });

  it("트리와 id가 겹치거나 형식이 틀린 항목은 버린다", () => {
    const good = makeTrashItem(tree, tree[1], texts, now);
    const items = parseTrash([good, { node: { id: "script-1", type: "memo", name: "x" }, deletedAt: now.toISOString() }, null], new Set(["script-1"]), new Set(["script-1"]));
    expect(items).toHaveLength(1);
    expect(items[0].node.id).toBe("folder-1");
  });
});

describe("수정고 버리기", () => {
  const meta = { id: "rev-1", name: "1고", note: "", createdAt: "2026-12-01T00:00:00.000Z", dir: ".dropkick-revisions/2026-12-01 1고", script: "script-1" };

  it("수정고 하나를 휴지통 항목으로 담고, 문서는 없다", () => {
    const item = makeRevisionTrashItem(meta, new Date("2026-12-07T00:00:00.000Z"));
    expect(item.kind).toBe("revision");
    expect(item.node.name).toBe("1고");
    expect(item.revisions).toEqual([meta]);
    expect(trashDocs(item)).toEqual([]);
  });

  it("project.json으로 저장했다 읽어도 수정고 항목으로 남는다", () => {
    const item = makeRevisionTrashItem(meta, new Date("2026-12-07T00:00:00.000Z"));
    const [read] = parseTrash(JSON.parse(JSON.stringify([item])), new Set(["script-1"]), new Set(["script-1"]));
    expect(read.kind).toBe("revision");
    expect(read.revisions?.[0].id).toBe("rev-1");
  });
});
