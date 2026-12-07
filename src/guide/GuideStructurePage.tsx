/**
 * 작성 가이드 2쪽: 이야기 구조.
 * # (막) · ## (시퀀스) · = (씬 요약) 세 기호를 버튼으로 누르면 오른쪽 예시 화면에 그 결과가 보인다.
 * 아래에 막을 나누면 3막 구조 창에 자동으로 묶인다는 안내 한 줄.
 * (글자 꾸미기·정렬은 워드프로세서와 같고 우클릭 "글자 모양"에 있어서 가이드에 넣지 않는다)
 */
import { useState } from "react";
import { GuideOutlineDemo, type OutlineKind } from "./GuideOutlineDemo";

const SYMBOLS: { kind: OutlineKind; key: string; name: string; how: string; typed: string }[] = [
  { kind: "act", key: "#", name: "막", how: "줄 맨 앞에서 # 와 띄어쓰기", typed: "# 1막" },
  { kind: "seq", key: "##", name: "시퀀스", how: "줄 맨 앞에서 ## 와 띄어쓰기", typed: "## A. 이상한 아침" },
  { kind: "syn", key: "=", name: "씬 요약", how: "씬헤딩 바로 아래 줄에서 = 와 띄어쓰기", typed: "= 미숙이 외장하드가…" },
];

export function GuideStructurePage() {
  const [show, setShow] = useState<OutlineKind>("act");

  return (
    <div className="guide-quick guide-symbols">
      <p className="guide-structure-lead">
        원고에 기호 하나로 막 · 시퀀스 · 씬 요약 줄을 넣을 수 있어요. 이 줄들은 인쇄되지 않고, 씬 목록에서 씬을 묶어 줘요.
        <br />
        기호를 눌러 원고와 씬 목록에 어떻게 보이는지 확인해 보세요.
      </p>

      <div className="guide-outline-layout">
        <div className="guide-outline-buttons" role="tablist" aria-label="기호">
          {SYMBOLS.map((s) => (
            <button
              key={s.kind}
              type="button"
              role="tab"
              aria-selected={show === s.kind}
              className={`guide-outline-button${show === s.kind ? " active" : ""}`}
              onClick={() => setShow(s.kind)}
            >
              <span className="guide-outline-key">{s.key}</span>
              <span className="guide-outline-text">
                <strong>{s.name}</strong>
                <span>{s.how}</span>
                <code>{s.typed}</code>
              </span>
            </button>
          ))}
        </div>
        <GuideOutlineDemo key={show} show={show} />
      </div>

      <p className="guide-outline-note">
        3막 구조 창을 쓰려면 막(#)으로 씬을 나눠 주세요. 막 이름을 1막 · 2막 전반 · 2막 후반 · 3막으로 적으면, 3막 구조 창에 씬이
        자동으로 묶여요.
      </p>
    </div>
  );
}
