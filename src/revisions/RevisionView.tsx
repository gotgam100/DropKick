/**
 * 수정고 보기: 원고(읽기 전용), 설정 문서, 다른 고나 지금 원고와 비교.
 * 이 고로 되돌리기가 맨 앞에 있고, PDF로 내보내기와 버리기는 ⋯ 메뉴에 있다.
 */
import { useEffect, useMemo, useState, type ReactNode } from "react";
import type { ScriptLine } from "../editor/lineStyles";
import { ScriptPreview } from "../editor/ScriptPreview";
import { fromFountain } from "../fountain/fountain";
import { isLineStyle } from "../editor/styles";
import type { RevisionMeta } from "../project/model";
import { compareScripts, diffText } from "./diff";
import type { RevisionContent } from "./revisions";
import { comparableDocText } from "./docText";

export type Snapshot = { name: string; lines: ScriptLine[]; docs: RevisionContent["docs"]; pages?: number; runtime?: number };

type Props = {
  meta: RevisionMeta;
  revisions: RevisionMeta[];
  load: (meta: RevisionMeta) => Promise<RevisionContent | null>;
  current: () => Snapshot;
  onRestore: () => void;
  onExportPdf: (script: string) => void;
  onDelete: () => void;
};

const linesOf = (script: string) => fromFountain(script).lines.filter((l) => isLineStyle(l.style));
const when = (iso: string) =>
  new Date(iso).toLocaleString("ko-KR", { year: "numeric", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit" });

/** 설정 문서 하나를 비교: 원고처럼 문서 전체를 보여 주고 새 줄은 파란 바탕, 지운 줄은 빨간 취소선 */
function DocComparison({ before, after, docId, direction }: { before: Snapshot; after: Snapshot; docId: string; direction: ReactNode }) {
  const old = before.docs.find((d) => d.doc.id === docId);
  const now = after.docs.find((d) => d.doc.id === docId);
  const doc = (now ?? old)?.doc;
  const ops = useMemo(
    () => (doc ? diffText(old ? comparableDocText(doc.type, old.text) : "", now ? comparableDocText(doc.type, now.text) : "") : []),
    [doc, old, now],
  );
  if (!doc) return <p className="panel-empty">이 문서는 비교할 두 원고 모두에 없어요.</p>;
  const added = ops.filter((o) => o.kind === "add").length;
  const removed = ops.filter((o) => o.kind === "del").length;
  const state = !old ? "새로 생긴 문서" : !now ? "지워진 문서" : added + removed === 0 ? "바뀐 곳 없음" : null;
  return (
    <>
      <div className="compare-top">
        <div className="compare-summary">
          <div className="compare-stat">
            <span className="compare-stat-label">문서</span>
            <span className="compare-stat-value">{doc.name}</span>
          </div>
          <div className="compare-stat">
            <span className="compare-stat-label">줄</span>
            <span className="compare-stat-value">
              {state ?? (
                <>
                  <em className="plus">+{added}</em> <em className="minus">−{removed}</em>
                </>
              )}
            </span>
          </div>
          {direction}
        </div>
      </div>
      <div className="desk compare-desk">
        <article className="text-page revision-doc doc-diff">
          {ops.map((op, i) => (
            <div
              key={i}
              className={`doc-diff-line doc-diff-${op.kind}`}
              // 빈 줄은 이름표 없이 옅은 바탕만 (취소선이 '-'처럼 보이지 않게 글자 없는 칸으로)
              data-badge={op.line.text.trim() ? (op.kind === "add" ? "+ 추가" : op.kind === "del" ? "− 삭제" : undefined) : undefined}
            >
              {op.line.text || "\u200b"}
            </div>
          ))}
        </article>
      </div>
    </>
  );
}

function Comparison({ before, after, direction }: { before: Snapshot; after: Snapshot; direction: ReactNode }) {
  const script = useMemo(() => compareScripts(before.lines, after.lines), [before, after]);
  const [scrollTo, setScrollTo] = useState<{ line: number; seq: number } | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  // 바뀐 설정 문서 수 (자세한 비교는 "문서 ▾"에서 문서를 골라 본다)
  const docChanges = useMemo(() => {
    const beforeById = new Map(before.docs.map((d) => [d.doc.id, d]));
    const afterIds = new Set(after.docs.map((d) => d.doc.id));
    let count = 0;
    for (const d of after.docs) {
      const old = beforeById.get(d.doc.id);
      if (!old || old.text !== d.text || old.doc.name !== d.doc.name) count++;
    }
    for (const d of before.docs) if (!afterIds.has(d.doc.id)) count++;
    return count;
  }, [before, after]);
  const label = { added: "새 씬", removed: "삭제 포함", changed: "고친 씬", same: "그대로" } as const;

  // 막대는 비교 대상 원고(after) 하나를 기준으로: 1씬(S#1~) = 1막대.
  // 첫 씬 앞(FADE IN: 등, number === 0)이나 지운 옛 씬은 해당 자리의 실제 씬 막대에 합쳐서 표시한다.
  const barScenes = useMemo(() => {
    const realScenes = script.scenes.filter((s) => s.kind !== "removed" && s.number > 0);
    const base = realScenes.length > 0 ? realScenes : script.scenes.filter((s) => s.kind !== "removed");
    const present = base.map((s) => ({ ...s, deletedScenes: [] as typeof script.scenes }));
    if (present.length === 0) return present;
    // 첫 씬 앞(number === 0)에 수정이 있으면 S#1 막대에 합친다.
    for (const pre of script.scenes.filter((s) => s.kind !== "removed" && s.number === 0 && realScenes.length > 0)) {
      present[0].added += pre.added;
      present[0].removed += pre.removed;
      if (pre.kind !== "same" && present[0].kind === "same") present[0].kind = "changed";
    }
    for (const rem of script.scenes.filter((s) => s.kind === "removed")) {
      const target = present.find((p) => p.anchor >= rem.anchor) ?? present[present.length - 1];
      target.deletedScenes.push(rem);
    }
    return present;
  }, [script]);

  const barKind = (s: (typeof barScenes)[number]): "added" | "changed" | "removed" | "same" => {
    if (s.kind === "added") return "added";
    if (s.deletedScenes.length > 0 && s.kind === "same") return "removed";
    if (s.kind === "changed" && s.added === 0 && s.removed > 0) return "removed";
    if (s.kind === "changed") return "changed";
    return "same";
  };

  const sizes = barScenes.map((s) => Math.max(1, s.size));
  const maxSize = Math.max(1, ...sizes);
  const changedIdx = barScenes.map((s, i) => (barKind(s) !== "same" ? i : -1)).filter((i) => i >= 0);
  const go = (i: number) => {
    setSelected(i);
    setScrollTo({ line: barScenes[i].anchor, seq: Date.now() });
  };
  const step = (dir: 1 | -1) => {
    if (changedIdx.length === 0) return;
    const from = selected ?? (dir === 1 ? -1 : barScenes.length);
    const next = dir === 1 ? changedIdx.find((i) => i > from) ?? changedIdx[0] : [...changedIdx].reverse().find((i) => i < from) ?? changedIdx[changedIdx.length - 1];
    go(next);
  };
  const delta = (a: number, b: number, unit: string) => {
    const d = b - a;
    return (
      <>
        {a}
        {unit} → {b}
        {unit}
        {d !== 0 && <em className={d > 0 ? "plus" : "minus"}> ({d > 0 ? `+${d}` : `−${-d}`})</em>}
      </>
    );
  };
  const cleanHeading = (h: string) =>
    h.replace(/^\s*(?:(?:S\s*#|#)\s*\d+[A-Z]?\.?|\d+[A-Z]?\.)\s*/i, "").trim() || "(첫 씬 앞)";
  const sceneTitle = (s: (typeof barScenes)[number]) => {
    const k = barKind(s);
    const num = s.number > 0 ? `${s.number}. · ` : "";
    const delNote =
      s.deletedScenes.length > 0
        ? ` (앞에서 지운 씬 ${s.deletedScenes.map((d) => `옛 ${d.number}.`).join(", ")})`
        : "";
    const counts = s.added || s.removed ? ` (+${s.added} −${s.removed})` : "";
    return `${num}${cleanHeading(s.heading)} — ${label[k]}${counts}${delNote}`;
  };

  return (
    <>
      <div className="compare-top">
        <div className="compare-summary">
          <div className="compare-stat">
            <span className="compare-stat-label">씬</span>
            <span className="compare-stat-value">
              추가 {script.addedScenes} · 삭제 {script.removedScenes} · 변경 {script.changedScenes}
            </span>
          </div>
          <div className="compare-stat">
            <span className="compare-stat-label">줄</span>
            <span className="compare-stat-value">
              <em className="plus">+{script.addedLines}</em> <em className="minus">−{script.removedLines}</em>
            </span>
          </div>
          {before.pages !== undefined && after.pages !== undefined && (
            <div className="compare-stat">
              <span className="compare-stat-label">페이지</span>
              <span className="compare-stat-value">{delta(before.pages, after.pages, "")}</span>
            </div>
          )}
          {before.runtime !== undefined && after.runtime !== undefined && (
            <div className="compare-stat">
              <span className="compare-stat-label">러닝타임</span>
              <span className="compare-stat-value">약 {delta(before.runtime, after.runtime, "분")}</span>
            </div>
          )}
          {docChanges > 0 && (
            <div className="compare-stat">
              <span className="compare-stat-label">설정 문서</span>
              <span className="compare-stat-value">{docChanges}개 변경</span>
            </div>
          )}
          {direction}
        </div>

        <div className="compare-map">
          <div className="compare-map-head">
            <span className="compare-legend">
              <i className="swatch rev-swatch-added" /> 새 씬 <i className="swatch rev-swatch-changed" /> 고친 씬{" "}
              <i className="swatch rev-swatch-removed" /> 삭제 있음
            </span>
            <span className="compare-step">
              <button type="button" onClick={() => step(-1)} disabled={changedIdx.length === 0} title="이전 바뀐 씬으로">
                ‹ 이전
              </button>
              <button type="button" onClick={() => step(1)} disabled={changedIdx.length === 0} title="다음 바뀐 씬으로">
                다음 ›
              </button>
            </span>
          </div>

          <div className="scene-columns compare-columns" role="list" aria-label="씬별 수정 위치 (막대 하나가 씬 하나)">
            {barScenes.map((s, i) => {
              const k = barKind(s);
              const bothChangedAndDeleted = s.deletedScenes.length > 0 && k !== "removed";
              return (
                <button
                  key={`${s.anchor}-${i}`}
                  type="button"
                  role="listitem"
                  className={`scene-column rev-col-${k}${bothChangedAndDeleted ? " rev-col-has-del" : ""}${selected === i ? " current" : ""}`}
                  onClick={() => go(i)}
                  title={sceneTitle(s)}
                >
                  <span style={{ height: `${Math.max(10, (sizes[i] / maxSize) * 100)}%` }} />
                </button>
              );
            })}
          </div>
        </div>

      </div>

      <div className="desk compare-desk">
        <ScriptPreview lines={after.lines} marks={script.marks} scrollTo={scrollTo} />
      </div>
    </>
  );
}

export function RevisionView({ meta, revisions, load, current, onRestore, onExportPdf, onDelete }: Props) {
  const [content, setContent] = useState<RevisionContent | null>(null);
  // ⋯ 메뉴(PDF로 내보내기, 버리기)와 "문서 ▾" 목록이 열려 있는지
  const [moreOpen, setMoreOpen] = useState(false);
  const [docsOpen, setDocsOpen] = useState(false);
  useEffect(() => {
    if (!moreOpen && !docsOpen) return;
    const close = (e: Event) => {
      if (
        e instanceof KeyboardEvent
          ? e.key === "Escape"
          : !(e.target as Element | null)?.closest(".revision-menu, .revision-more, .revision-docs-toggle")
      ) {
        setMoreOpen(false);
        setDocsOpen(false);
      }
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [moreOpen, docsOpen]);
  // 보기: 원고("script") 또는 함께 보관된 문서 id. 비교는 켜고 끄는 따로 된 스위치
  const [view, setView] = useState<string>("script");
  const [compare, setCompare] = useState(false);
  const [target, setTarget] = useState<string>("current");
  const [targetSnapshot, setTargetSnapshot] = useState<Snapshot | null>(null);

  useEffect(() => {
    let alive = true;
    setContent(null);
    setView("script");
    setCompare(false);
    load(meta).then((c) => alive && setContent(c));
    return () => {
      alive = false;
    };
  }, [meta, load]);

  const lines = useMemo(() => (content ? linesOf(content.script) : []), [content]);
  const mine: Snapshot | null = useMemo(
    () => (content ? { name: meta.name, lines, docs: content.docs, pages: meta.stats?.pages, runtime: meta.stats?.runtimeMinutes } : null),
    [content, meta, lines],
  );

  // 비교 대상 불러오기
  useEffect(() => {
    if (!compare) return;
    if (target === "current") {
      setTargetSnapshot({ ...current(), name: "지금 원고" });
      return;
    }
    const other = revisions.find((r) => r.id === target);
    if (!other) return;
    let alive = true;
    load(other).then((c) => {
      if (alive && c)
        setTargetSnapshot({ name: other.name, lines: linesOf(c.script), docs: c.docs, pages: other.stats?.pages, runtime: other.stats?.runtimeMinutes });
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [compare, target, load, revisions]);

  const doc = content?.docs.find((d) => d.doc.id === view);
  // 문서 목록: 이 고의 문서 + 비교 중이면 비교 대상에만 있는 문서
  const docs = useMemo(() => {
    const list = (content?.docs ?? []).map((d) => d.doc);
    if (compare && targetSnapshot)
      for (const d of targetSnapshot.docs) if (!list.some((x) => x.id === d.doc.id)) list.push(d.doc);
    return list;
  }, [content, compare, targetSnapshot]);
  // 비교 중: 바뀐 문서 표시용
  const changedDocs = useMemo(() => {
    const out = new Set<string>();
    if (!compare || !targetSnapshot || !content) return out;
    for (const d of docs) {
      const a = content.docs.find((x) => x.doc.id === d.id);
      const b = targetSnapshot.docs.find((x) => x.doc.id === d.id);
      if (a?.text !== b?.text || a?.doc.name !== b?.doc.name) out.add(d.id);
    }
    return out;
  }, [compare, targetSnapshot, content, docs]);
  const viewDoc = docs.find((d) => d.id === view);
  // 원고나 문서를 고르면 그것을 보여 준다 (비교 중이면 그것끼리 비교)
  const show = (next: string) => {
    setView(next);
    setDocsOpen(false);
  };
  const otherRevisions = revisions.filter((r) => r.id !== meta.id);

  // 비교 대상 고르기 ("3고 → 지금 원고 ▾"): 비교 요약 줄 오른쪽에 둔다
  const direction = (
    <span className="revision-compare-direction">
      <strong className="compare-chip compare-chip-old" title={`이전: ${meta.name}`}>
        {meta.name}
      </strong>
      <span className="compare-arrow" aria-hidden="true">⇄</span>
      {otherRevisions.length === 0 ? (
        <strong className="compare-chip compare-chip-new" title="이후: 지금 원고">
          지금 원고
        </strong>
      ) : (
        <span className="compare-chip compare-chip-new compare-chip-select" title="이후: 비교할 대상 고르기">
          <select
            className="compare-target-select"
            aria-label="비교할 대상"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
          >
            <option value="current">지금 원고</option>
            {otherRevisions.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
          <span className="compare-chip-caret" aria-hidden="true">
            ▾
          </span>
        </span>
      )}
    </span>
  );

  // 이름에 마우스를 올리면 보이는 자세한 정보 (씬 수, 메모)
  const details = [
    meta.stats ? `씬 ${meta.stats.scenes}개` : "",
    meta.note ? `메모: ${meta.note}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  return (
    <main className="revision-view">
      <header className="revision-header">
        <div className="revision-title" title={details || undefined}>
          <span className="revision-kicker">수정고</span>
          <h2>{meta.name}</h2>
          <span className="revision-when">
            {when(meta.createdAt)}
            {meta.stats && ` · ${meta.stats.pages}페이지 · 약 ${meta.stats.runtimeMinutes}분`}
          </span>
        </div>
        <div className="revision-actions">
          <div className="revision-switch" role="group" aria-label="보기">
            <button
              type="button"
              className={view === "script" ? "active" : ""}
              aria-pressed={view === "script"}
              onClick={() => show("script")}
            >
              원고
            </button>
            {docs.length > 0 && (
              <button
                type="button"
                className={`revision-docs-toggle${viewDoc ? " active" : ""}${compare && changedDocs.size > 0 ? " has-changes" : ""}`}
                aria-haspopup="menu"
                aria-expanded={docsOpen}
                title="이 수정고에 함께 보관된 문서"
                onClick={() => {
                  setMoreOpen(false);
                  setDocsOpen((open) => !open);
                }}
              >
                {viewDoc ? viewDoc.name : `문서 ${docs.length}`}
                {compare && changedDocs.size > 0 && <span className="revision-changed-dot" title={`바뀐 문서 ${changedDocs.size}개`} />} ▾
              </button>
            )}
            {docsOpen && (
              <div className="revision-menu revision-docs-menu" role="menu">
                {docs.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    role="menuitem"
                    className={view === d.id ? "checked" : ""}
                    onClick={() => show(d.id)}
                  >
                    {d.name}
                    {changedDocs.has(d.id) && <span className="revision-changed-tag">바뀜</span>}
                  </button>
                ))}
              </div>
            )}
          </div>
          <button
            type="button"
            className={`revision-compare-toggle${compare ? " active" : ""}`}
            aria-pressed={compare}
            title={compare ? "비교 끄고 수정고 보기" : "지금 원고나 다른 수정고와 비교하기"}
            onClick={() => {
              setDocsOpen(false);
              setCompare((on) => !on);
            }}
          >
            <span aria-hidden="true">⇄</span> 비교
          </button>
          <button type="button" className="primary" onClick={onRestore} disabled={!content}>
            <span className="revision-restore-long">이 고로 </span>되돌리기
          </button>
          <button
            type="button"
            className="revision-more"
            aria-label="더 보기"
            aria-haspopup="menu"
            aria-expanded={moreOpen}
            title="PDF로 내보내기 · 버리기"
            onClick={() => {
              setDocsOpen(false);
              setMoreOpen((open) => !open);
            }}
          >
            ⋯
          </button>
          {moreOpen && (
            <div className="revision-menu" role="menu">
              <button
                type="button"
                role="menuitem"
                disabled={!content}
                onClick={() => {
                  setMoreOpen(false);
                  if (content) onExportPdf(content.script);
                }}
              >
                PDF로 내보내기
              </button>
              <button
                type="button"
                role="menuitem"
                className="danger"
                onClick={() => {
                  setMoreOpen(false);
                  onDelete();
                }}
              >
                버리기
              </button>
            </div>
          )}
        </div>
      </header>

      <div className={compare ? "revision-body compare-mode" : "revision-body"}>
        {!content ? (
          <p className="panel-empty">불러오는 중…</p>
        ) : compare ? (
          <div className="revision-compare">
            {mine && targetSnapshot ? (
              view === "script" ? (
                <Comparison before={mine} after={targetSnapshot} direction={direction} />
              ) : (
                <DocComparison before={mine} after={targetSnapshot} docId={view} direction={direction} />
              )
            ) : (
              <p className="panel-empty">불러오는 중…</p>
            )}
          </div>
        ) : doc ? (
          <article className="text-page revision-doc">
            <pre>{doc.text}</pre>
          </article>
        ) : (
          <div className="desk revision-desk">
            <ScriptPreview lines={lines} />
          </div>
        )}
      </div>
    </main>
  );
}
