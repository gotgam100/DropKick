import { IS_IPHONE } from "../platform";
import { useEffect, useState } from "react";
import { formatEighths, type ScriptAnalysis, type SceneSummary } from "../analysis/analyze";
import { countPlaces, groupScenesByPlace } from "../analysis/places";
import { PHASE_LABEL, storyFlow } from "../analysis/storyFlow";

type Props = {
  analysis: ScriptAnalysis;
  currentSceneLine: number | null;
  onSelectScene: (line: number) => void;
  onSelectCharacter: (name: string) => void;
  /** 이 인물의 인물 설정 문서가 있는지 */
  hasProfile: (name: string) => boolean;
  /** 인물 설정 열기 (없으면 만든다) */
  onOpenProfile: (name: string) => void;
  onRenameCharacter: (name: string) => void;
  /** 원고 글자 수 (공백 포함, 줄바꿈 제외) */
  chars: number;
};

const fmt = new Intl.NumberFormat("ko-KR");

function percent(part: number, total: number) {
  return total > 0 ? Math.round((part / total) * 100) : 0;
}

/** 오른쪽 통계 화면 */
export function StatsPanel({
  analysis,
  currentSceneLine,
  onSelectScene,
  onSelectCharacter,
  hasProfile,
  onOpenProfile,
  onRenameCharacter,
  chars,
}: Props) {
  const { scenes, characters } = analysis;
  // 인물 · 장소를 눌러 펼친 씬 목록
  const [openCharacters, setOpenCharacters] = useState<Set<string>>(new Set());
  const [openPlaces, setOpenPlaces] = useState<Set<string>>(new Set());
  // 인물 줄 오른쪽 ⋯ 메뉴가 열려 있는 인물
  const [menuFor, setMenuFor] = useState<string | null>(null);
  useEffect(() => {
    if (menuFor === null) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !(e.target as Element | null)?.closest(".bar-menu, .bar-more")) setMenuFor(null);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [menuFor]);
  const places = groupScenesByPlace(scenes);
  const toggleIn = (setter: typeof setOpenCharacters, key: string) =>
    setter((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  const sceneChips = (list: { line: number; number: number }[]) => (
    <div className="scene-chips">
      {list.map((sc) => (
        <button
          key={sc.line}
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onSelectScene(sc.line)}
        >
          {sc.number}
        </button>
      ))}
    </div>
  );
  const textTotal = analysis.dialogueChars + analysis.actionChars;
  const dialoguePct = percent(analysis.dialogueChars, textTotal);
  const maxChars = Math.max(1, ...characters.map((c) => c.dialogueChars));
  const maxEighths = Math.max(1, ...scenes.map((s) => s.eighths));
  const longest = [...scenes].sort((a, b) => b.eighths - a.eighths).slice(0, 5);
  const flow = storyFlow(analysis);
  const currentIndex = scenes.findIndex((s) => s.line === currentSceneLine);

  return (
    <aside className="panel stats-panel" aria-label="통계">
      <header className="panel-header">
        <h2>통계</h2>
      </header>

      <div className="panel-body">
        <section className="stat-summary">
          <div className="stat-big">
            <div className="stat-tile">
              <span className="stat-label">페이지</span>
              <span className="stat-value">{fmt.format(analysis.pages)}</span>
            </div>
            <div className="stat-tile" title="할리우드 표준 형식(1페이지 ≈ 1분)으로 계산한 값입니다.">
              <span className="stat-label">예상 러닝타임</span>
              <span className="stat-value">
                {fmt.format(analysis.runtimeMinutes)}
                <small>분</small>
              </span>
            </div>
          </div>
          <p className="stat-small">
            <span>씬 {fmt.format(scenes.length)}</span>
            <span>인물 {fmt.format(characters.length)}</span>
            <span title="실내·실외와 장소 이름까지 같으면 같은 장소로 셉니다.">장소 {fmt.format(countPlaces(scenes))}</span>
            <span title="띄어쓰기를 포함한 글자 수입니다.">글자 {fmt.format(chars)}</span>
          </p>
        </section>

        <section className="stat-section">
          <h3>이야기 흐름</h3>
          <div className="stat-card story-flow">
            {scenes.length === 0 ? (
              <p className="panel-empty">{IS_IPHONE ? "씬헤딩을 쓰면 나타납니다." : "씬헤딩(⌘1)을 쓰면 나타납니다."}</p>
            ) : (
              <>
                <div className="flow-caret-row" aria-hidden="true">
                  {currentIndex >= 0 && (
                    <span className="flow-caret" style={{ left: `${((currentIndex + 0.5) / scenes.length) * 100}%` }}>
                      ▼
                    </span>
                  )}
                </div>
                <div className="scene-columns" role="list" aria-label="씬별 길이 (1/8페이지 단위)">
                  {scenes.map((s: SceneSummary, i) => (
                    <button
                      key={s.line}
                      type="button"
                      role="listitem"
                      className={[
                        "scene-column",
                        s.line === currentSceneLine ? "current" : "",
                        flow.phases ? `phase-${flow.phases[i] ?? "none"}` : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => onSelectScene(s.line)}
                      title={`${s.number}. · ${formatEighths(s.eighths)}페이지 · ${s.heading.replace(/^\s*(?:(?:S\s*#|#)\s*\d+[A-Z]?\.?|\d+[A-Z]?\.)\s*/i, "")}`}
                    >
                      <span style={{ height: `${Math.max(4, (s.eighths / maxEighths) * 100)}%` }} />
                    </button>
                  ))}
                </div>
                {flow.phases && (
                  <div className="flow-acts">
                    {flow.segments.map((seg, i) => (
                      <span
                        key={i}
                        className={`flow-act ${seg.phase ? `phase-${seg.phase}` : "phase-none"}`}
                        style={{ flexGrow: seg.scenes }}
                        title={`${seg.phase ? PHASE_LABEL[seg.phase] : "막을 정하지 않은 씬"} · ${formatEighths(seg.eighths)}페이지 · 씬 ${seg.scenes}개`}
                      >
                        {seg.phase ? PHASE_LABEL[seg.phase] : "\u00a0"}
                      </span>
                    ))}
                  </div>
                )}
                {flow.source !== "named" && (
                  <p className="scene-columns-caption">
                    {flow.source === "acts"
                      ? "막(#) 줄로 나눈 색입니다. #을 치고 1막·2막 전반·2막 후반·3막을 고르면 3막 구조와 이어집니다."
                      : "#을 치고 1막·2막 전반·2막 후반·3막을 고르면 막마다 색이 나뉩니다."}
                  </p>
                )}
              </>
            )}
          </div>
        </section>

        <section className="stat-section">
          <h3>대사와 액션</h3>
          <div className="stat-card">
            {textTotal === 0 ? (
              <p className="panel-empty">아직 글이 없습니다.</p>
            ) : (
              <>
                <div
                  className="ratio-bar"
                  role="img"
                  aria-label={`대사 ${dialoguePct}%, 액션 ${100 - dialoguePct}%`}
                >
                  {dialoguePct > 0 && (
                    <span
                      className="ratio-dialogue"
                      style={{ flexGrow: analysis.dialogueChars }}
                      title={`대사 ${fmt.format(analysis.dialogueChars)}자 (${dialoguePct}%)`}
                    />
                  )}
                  {dialoguePct < 100 && (
                    <span
                      className="ratio-action"
                      style={{ flexGrow: analysis.actionChars }}
                      title={`액션 ${fmt.format(analysis.actionChars)}자 (${100 - dialoguePct}%)`}
                    />
                  )}
                </div>
                <div className="ratio-legend">
                  <span>
                    <i className="swatch ratio-dialogue" /> 대사 {dialoguePct}%
                  </span>
                  <span>
                    <i className="swatch ratio-action" /> 액션 {100 - dialoguePct}%
                  </span>
                </div>
              </>
            )}
          </div>
        </section>

        <section className="stat-section">
          <h3>인물</h3>
          <div className="stat-card">
            {characters.length === 0 ? (
              <p className="panel-empty">{IS_IPHONE ? "인물과 대사를 쓰면 나타납니다." : "인물(⌘3)과 대사(⌘4)를 쓰면 나타납니다."}</p>
            ) : (
              <ul className="bar-list">
                {characters.map((c) => (
                  <li key={c.name}>
                    <button
                      type="button"
                      className="bar-row"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => onSelectCharacter(c.name)}
                      title={`${c.name}: 대사 ${fmt.format(c.speeches)}회, ${fmt.format(c.dialogueChars)}자, ${c.scenes}개 씬 (첫 등장 ${c.firstScene}.) — 누르면 사이드바에서 등장 씬 찾기`}
                    >
                      <span className="bar-label">{c.name}</span>
                      <span className="bar-track">
                        <span
                          className="bar-fill"
                          style={{ width: `${Math.max(2, (c.dialogueChars / maxChars) * 100)}%` }}
                        />
                      </span>
                      <span className="bar-value">{fmt.format(c.dialogueChars)}자</span>
                      <span className="bar-sub">
                        대사 {fmt.format(c.speeches)}회 · 씬 {c.scenes}개
                      </span>
                    </button>
                    <button
                      type="button"
                      className="bar-more"
                      aria-label={`${c.name} 설정`}
                      aria-haspopup="menu"
                      aria-expanded={menuFor === c.name}
                      title="설정 · 이름 일괄 바꾸기 · 등장 씬"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => setMenuFor(menuFor === c.name ? null : c.name)}
                    >
                      <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" aria-hidden="true">
                        <path d="M2 4.5h7M12 4.5h2M2 11.5h2M7 11.5h7" />
                        <circle cx="10.5" cy="4.5" r="1.5" />
                        <circle cx="5.5" cy="11.5" r="1.5" />
                      </svg>
                    </button>
                    {menuFor === c.name && (
                      <div className="bar-menu" role="menu">
                        <button
                          type="button"
                          role="menuitem"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => {
                            setMenuFor(null);
                            onOpenProfile(c.name);
                          }}
                        >
                          {hasProfile(c.name) ? "설정 열기" : "설정 만들기"}
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => {
                            setMenuFor(null);
                            onRenameCharacter(c.name);
                          }}
                        >
                          이름 일괄 바꾸기
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => {
                            setMenuFor(null);
                            toggleIn(setOpenCharacters, c.name);
                          }}
                        >
                          {openCharacters.has(c.name) ? "등장 씬 접기" : "등장 씬 보기"}
                        </button>
                      </div>
                    )}
                    {openCharacters.has(c.name) && sceneChips(scenes.filter((sc) => sc.characters.includes(c.name)))}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <section className="stat-section">
          <h3>장소별 씬</h3>
          <div className="stat-card">
            {places.length === 0 ? (
              <p className="panel-empty">{IS_IPHONE ? "씬헤딩을 쓰면 나타납니다." : "씬헤딩(⌘1)을 쓰면 나타납니다."}</p>
            ) : (
              <ul className="place-list">
                {places.map((g) => (
                  <li key={g.place}>
                    <button
                      type="button"
                      className="place-row"
                      aria-expanded={openPlaces.has(g.place)}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => toggleIn(setOpenPlaces, g.place)}
                      title="누르면 이 장소가 나오는 씬을 펼칩니다"
                    >
                      <span className="bar-label">{g.place}</span>
                      <span className="bar-value">씬 {g.scenes.length}개</span>
                    </button>
                    {openPlaces.has(g.place) && sceneChips(g.scenes)}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        {scenes.length > 0 && (
          <section className="stat-section">
            <h3>가장 긴 씬</h3>
            <ol className="stat-card longest-list">
              {longest.map((s) => (
                <li key={s.line}>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => onSelectScene(s.line)}
                  >
                    <span className="scene-number">{s.number}.</span>
                    <span className="scene-heading">{s.heading.replace(/^\s*(?:(?:S\s*#|#)\s*\d+[A-Z]?\.?|\d+[A-Z]?\.)\s*/i, "")}</span>
                    <span className="bar-value">{formatEighths(s.eighths)}p</span>
                  </button>
                </li>
              ))}
            </ol>
          </section>
        )}
      </div>
    </aside>
  );
}
