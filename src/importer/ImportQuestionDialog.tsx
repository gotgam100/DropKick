import { useEffect, useState } from "react";
import { LINE_STYLES, STYLE_LABELS, type LineStyle } from "../editor/styles";
import type { Answers, Question } from "./types";
import { Choice, Group, Popup, Row } from "../settings/settingsUi";

type Props = {
  questions: Question[];
  onAnswer: (answers: Answers | null) => void;
};

/** 분석 전에 확실하지 않은 부분만 골라 작가에게 물어보는 창 */
export function ImportQuestionDialog({ questions, onAnswer }: Props) {
  const cover = questions.find((q) => q.id === "cover");
  const character = questions.find((q) => q.id === "character");
  const subheader = questions.find((q) => q.id === "subheader");

  const [isCover, setIsCover] = useState(true);
  const [title, setTitle] = useState(cover?.title ?? "");
  // 인물 위치: 맨 앞 보기를 미리 고르고, "인물 이름 줄 없음"은 -1
  const [characterX, setCharacterX] = useState<number>(character?.options[0]?.x ?? -1);
  // 헷갈린 줄마다 스타일 고르기 (처음에는 서브 헤더)
  const [lineStyles, setLineStyles] = useState<Record<string, LineStyle>>({});

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onAnswer(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onAnswer]);

  const submit = () => {
    const answers: Answers = {};
    if (cover) answers.cover = { isCover, title };
    if (character) answers.characterX = characterX < 0 ? null : characterX;
    if (subheader) answers.lineStyles = Object.fromEntries(subheader.samples.map((t) => [t, lineStyles[t] ?? "subheader"]));
    onAnswer(answers);
  };

  return (
    <div className="dialog-backdrop">
      <form
        className="dialog import-result settings-mac-lite"
        role="dialog"
        aria-label="가져오기 전 확인"
        onMouseDown={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <h2>가져오기 전에 확인할게요</h2>
        <p className="dialog-hint">글자 위치만으로는 확실하지 않은 부분입니다. 답해 주시면 그대로 반영해서 가져옵니다.</p>

        <div className="dialog-groups">
          {cover && (
            <Group title="첫 쪽이 표지인가요?">
              <div role="radiogroup" aria-label="첫 쪽이 표지인가요?">
                <Choice checked={isCover} onSelect={() => setIsCover(true)}>
                  네, 표지입니다 (본문에서 뺍니다)
                </Choice>
                {isCover && (
                  <Row label="제목">
                    <input className="settings-input dialog-row-input" aria-label="제목" value={title} onChange={(e) => setTitle(e.target.value)} />
                  </Row>
                )}
                <Choice checked={!isCover} onSelect={() => setIsCover(false)}>
                  아니요, 본문에 포함합니다
                </Choice>
              </div>
            </Group>
          )}

          {character && (
            <Group title="인물 이름은 어느 글인가요?" info="대사 앞에 나오는 인물 이름이 적힌 쪽을 골라 주세요.">
              <div role="radiogroup" aria-label="인물 이름은 어느 글인가요?">
                {character.options.map((option) => (
                  <Choice key={option.x} checked={characterX === option.x} onSelect={() => setCharacterX(option.x)}>
                    {option.samples.join(" · ")}
                  </Choice>
                ))}
                <Choice checked={characterX < 0} onSelect={() => setCharacterX(-1)}>
                  이 중에는 없어요 (인물 이름 줄이 따로 없습니다)
                </Choice>
              </div>
            </Group>
          )}

          {subheader && (
            <Group title="이 줄들은 어떤 요소인가요?" info="본문과 글씨체가 달라서 자동으로 정하기 어려웠던 줄입니다. 줄마다 요소를 골라 주세요.">
              {subheader.samples.map((text) => (
                <Row key={text} label={<span className="import-line-text">{text}</span>}>
                  <Popup
                    label={`${text} 요소`}
                    value={lineStyles[text] ?? "subheader"}
                    options={LINE_STYLES.map((style) => ({ value: style, label: STYLE_LABELS[style] }))}
                    onChange={(style) => setLineStyles({ ...lineStyles, [text]: style as LineStyle })}
                  />
                </Row>
              ))}
            </Group>
          )}
        </div>

        <div className="dialog-actions">
          <button type="button" onClick={() => onAnswer(null)}>
            가져오기 취소
          </button>
          <button type="submit" className="primary" autoFocus>
            이대로 가져오기
          </button>
        </div>
      </form>
    </div>
  );
}
