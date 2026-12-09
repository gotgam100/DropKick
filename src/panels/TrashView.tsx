import { IS_TOUCH_DEVICE } from "../platform";
import { useEffect, useState } from "react";
import { ScriptPreview } from "../editor/ScriptPreview";
import { scriptLinesOf } from "../fountain/fountain";
import { DOC_TYPE_LABELS, type DocNode } from "../project/model";
import type { RevisionMeta } from "../project/model";
import { trashDocs, type TrashItem } from "../project/trash";
import type { RevisionContent } from "../revisions/revisions";

/**
 * 휴지통에 버린 항목을 읽기 전용으로 보여 준다. (고칠 수 없고, 되살리기는 사이드바 우클릭 메뉴에서 한다)
 * 폴더는 안의 문서를 차례로 보여 준다. 수정고는 보관한 원고를 보여 준다.
 */
export function TrashView({
  item,
  loadRevision,
}: {
  item: TrashItem;
  loadRevision?: (meta: RevisionMeta) => Promise<RevisionContent | null>;
}) {
  const revision = item.kind === "revision" ? item.revisions?.[0] : undefined;
  const [revisionScript, setRevisionScript] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    if (!revision || !loadRevision) return;
    let alive = true;
    setRevisionScript(undefined);
    loadRevision(revision).then((c) => {
      if (alive) setRevisionScript(c ? c.script : null);
    });
    return () => {
      alive = false;
    };
  }, [revision, loadRevision]);
  const docs = trashDocs(item);
  const when = new Date(item.deletedAt).toLocaleDateString("ko-KR", { year: "numeric", month: "long", day: "numeric" });
  const single = item.node.type !== "folder" ? docs[0] : null;

  return (
    <main className="trash-view">
      <div className="trash-view-bar">
        <strong>휴지통</strong>
        <span className="trash-view-name">
          {revision ? "수정고 · " : ""}
          {item.node.name}
        </span>
        <span className="muted">{when}에 버림 · 읽기 전용</span>
        <span className="trash-view-hint">{IS_TOUCH_DEVICE ? "되살리려면 목록의 휴지통에서 항목을 꾹 눌러 → 되살리기" : "되살리려면 사이드바 휴지통에서 우클릭 → 되살리기"}</span>
      </div>
      {revision ? (
        <div className="desk trash-view-desk">
          {revisionScript ? (
            <ScriptPreview lines={scriptLinesOf(revisionScript).lines} />
          ) : (
            <p className="panel-empty">{revisionScript === null ? "수정고 내용을 읽지 못했습니다." : "불러오는 중…"}</p>
          )}
        </div>
      ) : single && single.type === "script" ? (
        <div className="desk trash-view-desk">
          <ScriptPreview lines={scriptLinesOf(item.texts[single.id] ?? "").lines} />
        </div>
      ) : (
        <div className="text-desk">
          {docs.length === 0 && <p className="panel-empty">빈 폴더입니다.</p>}
          {docs.map((doc) => (
            <TrashDoc key={doc.id} doc={doc} text={item.texts[doc.id] ?? ""} showName={!single} />
          ))}
        </div>
      )}
    </main>
  );
}

function TrashDoc({ doc, text, showName }: { doc: DocNode; text: string; showName: boolean }) {
  return (
    <article className="text-page trash-text-page">
      {showName && (
        <h3 className="trash-doc-name">
          {doc.name} <span className="muted">{DOC_TYPE_LABELS[doc.type]}</span>
        </h3>
      )}
      {doc.type === "structure" ? (
        <p className="muted">3막 구조는 되살린 뒤에 볼 수 있어요.</p>
      ) : text.trim() ? (
        <div className="trash-text">{text}</div>
      ) : (
        <p className="muted">내용이 없습니다.</p>
      )}
    </article>
  );
}
