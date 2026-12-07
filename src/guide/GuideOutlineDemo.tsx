/**
 * 가이드 2쪽 '이야기 구조'의 예시 화면: 씬 목록(왼쪽)과 원고(오른쪽).
 * 기호 버튼(# · ## · =)을 누르면 그 기호로 생기는 줄(막 · 시퀀스 · 씬 요약)을 잠깐 테두리로 보여 준다.
 * 예시 스크립트 <잃어버린 외장하드를 찾는 이상한 모험>의 앞 씬 세 개를 쓴다.
 */
import { useMemo } from "react";
import type { StoryPhase } from "../analysis/storyFlow";
import { fromFountain } from "../fountain/fountain";
import { SAMPLE_KOREAN_SCRIPT_FOUNTAIN } from "./sampleScript";

export type OutlineKind = "act" | "seq" | "syn";

const SEQUENCE = "A. 이상한 아침";
const SYNOPSIS = "미숙이 외장하드가 없어진 것을 알게 된다.";
/** 씬 1·2 뒤에 이어지는 원고를 줄였다는 표시 */
const ELLIPSIS = "......";

type Item =
  | { kind: "act"; title: string; phase: StoryPhase }
  | { kind: "seq"; title: string }
  | { kind: "scene"; n: number; synopsis?: string };

/** 기호마다 원고 줄 차례. 앞 기호로 만든 줄은 그대로 두고 쌓는다 */
function itemsFor(show: OutlineKind): Item[] {
  const items: Item[] = [{ kind: "act", title: "1막", phase: "act-1" }];
  if (show !== "act") items.push({ kind: "seq", title: SEQUENCE });
  items.push({ kind: "scene", n: 0, synopsis: show === "syn" ? SYNOPSIS : undefined });
  items.push({ kind: "scene", n: 1 });
  items.push({ kind: "act", title: "2막 전반", phase: "act-2a" });
  items.push({ kind: "scene", n: 2 });
  return items;
}

/** 예시 스크립트 앞 씬 세 개: 씬헤딩과 바로 아래 줄 하나 */
function sampleScenes() {
  const lines = fromFountain(SAMPLE_KOREAN_SCRIPT_FOUNTAIN).lines;
  const scenes: { heading: string; next: { style: string; text: string } | null }[] = [];
  lines.forEach((l, i) => {
    if (l.style !== "scene" || scenes.length >= 3) return;
    const next = lines[i + 1];
    scenes.push({ heading: l.text, next: next && next.style !== "scene" ? next : null });
  });
  return scenes;
}

function Chevron() {
  return (
    <svg className="tree-chevron open" width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
      <path d="M3 2l4 3-4 3" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function GuideOutlineDemo({ show }: { show: OutlineKind }) {
  const scenes = useMemo(sampleScenes, []);
  const items = itemsFor(show);
  const fresh = (kind: OutlineKind) => (kind === show ? " guide-fresh" : "");

  // 씬 목록: 실제 사이드바(ProjectTree renderScenes)와 같은 들여쓰기.
  // 스크립트 줄 아래 한 칸(14px)은 빼고: 막 4, 시퀀스 4+10, 씬 12 + 막·시퀀스마다 10, 요약 12+16
  let depth = 0;
  const sidebar = items.map((item, i) => {
    if (item.kind === "act") {
      depth = 1;
      return (
        <div key={i} className={`tree-row tree-section tree-section-act tree-section-phase phase-${item.phase}${fresh("act")}`} style={{ paddingLeft: 4 }}>
          <span className="tree-toggle">
            <Chevron />
          </span>
          <span className="tree-section-tag">막</span>
          <span className="tree-name">{item.title}</span>
        </div>
      );
    }
    if (item.kind === "seq") {
      depth = 2;
      return (
        <div key={i} className={`tree-row tree-section tree-section-chapter${fresh("seq")}`} style={{ paddingLeft: 14 }}>
          <span className="tree-toggle">
            <Chevron />
          </span>
          <span className="tree-section-tag">시퀀스</span>
          <span className="tree-name">{item.title}</span>
        </div>
      );
    }
    return (
      <div key={i}>
        <div className="tree-row tree-scene" style={{ paddingLeft: 12 + depth * 10 }}>
          <span className="tree-twisty">{item.synopsis && <Chevron />}</span>
          <span className="scene-number">{item.n + 1}.</span>
          <span className="tree-name">{scenes[item.n]?.heading}</span>
        </div>
        {item.synopsis && (
          <div className={`tree-synopsis${fresh("syn")}`} style={{ marginLeft: 28 }}>
            <p>{item.synopsis}</p>
          </div>
        )}
      </div>
    );
  });

  const script = items.map((item, i) => {
    if (item.kind === "act") {
      return (
        <div key={i} className={`cm-line sl sl-act sl-phase phase-${item.phase}${fresh("act")}`}>
          {item.title}
        </div>
      );
    }
    if (item.kind === "seq") {
      return (
        <div key={i} className={`cm-line sl sl-chapter sl-continued${fresh("seq")}`}>
          {item.title}
        </div>
      );
    }
    const scene = scenes[item.n];
    return (
      <div key={i}>
        <div className="cm-line sl sl-scene">
          <span className="cm-scene-number cm-scene-num-left">{item.n + 1}.</span>
          {scene?.heading}
        </div>
        {item.synopsis && <div className={`cm-line sl sl-synopsis${fresh("syn")}`}>{item.synopsis}</div>}
        {scene?.next && <div className={`cm-line sl sl-${scene.next.style}`}>{scene.next.text}</div>}
        {item.n < 2 && <div className="cm-line sl sl-action sl-continued">{ELLIPSIS}</div>}
      </div>
    );
  });

  return (
    <div className="guide-outline-demo">
      <div className="guide-quick-cols">
        <div className="guide-quick-pane">
          <div className="guide-quick-label">씬 목록</div>
          <div className="guide-sidebar-demo" aria-label="사이드바 씬 목록 예시">
            {sidebar}
          </div>
        </div>
        <div className="guide-quick-pane">
          <div className="guide-quick-label">원고</div>
          <div className="guide-paper-col guide-quick-paper">
            <div className="guide-paper-container paper">
              <div className="guide-paper-content">{script}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
