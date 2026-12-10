# DropKick 설정 창 디자인 — 다른 프로그램에서 쓰기

DropKick 맥 앱의 설정 창(맥 시스템 설정 모양)을 다른 프로그램에서도 똑같이 쓸 수 있게 정리했다.

| 파일 | 내용 |
|---|---|
| `settings-kit.css` | **이것만 있으면 된다.** DropKick 안의 변수에 기대지 않는 독립 CSS. 라이트·다크 모두 |
| `demo.html` | 모든 부품을 쓴 예시. 브라우저로 열면 바로 보인다(큰 설정 창 + 작은 대화상자) |
| `settingsUi.tsx` | React를 쓰는 프로그램용 부품(`Group`·`Row`·`Switch`·`Info`·`Popup`·`Choice`·`SettingsIcon`). DropKick 원본 복사본 |

원본 위치: `src/settings/settingsUi.tsx`, `src/panels/panels.css`의 "설정: 맥 시스템 설정 모양" 부분, 색은 `src/App.css`.

---

## 1. 디자인 원칙 (이것만 지키면 같은 느낌이 난다)

1. **왼쪽 메뉴 + 오른쪽 카드**: 왼쪽에 메뉴 몇 개(각자 색 아이콘), 오른쪽에 "작은 묶음 제목 + 둥근 카드".
2. **카드는 바깥 선 없이, 줄 사이 선만**: 카드 바탕색만 살짝 다르고, 줄과 줄 사이에 얇은 선.
3. **한 줄 = 이름(왼쪽) + 조작(오른쪽)**: 스위치·펼침 목록·버튼은 늘 오른쪽 끝.
4. **설명은 숨겨 둔다**: 꼭 필요하면 이름 옆 ⓘ(마우스를 올리면 뜸, 문장마다 줄바꿈)나 이름 아래 작고 연한 글 한 줄.
5. **강조색은 한 가지**: 켠 스위치, 고른 메뉴, 고른 동그라미만 주황. 나머지는 무채색.
6. **웹 기본 부품은 쓰지 않는다**: 체크박스 → 스위치, 라디오 버튼 → `Choice` 카드 줄, 펼침 목록 → 글자만 보이는 맥 팝업 모양.
7. **한글은 단어 중간에서 줄을 바꾸지 않는다**(`word-break: keep-all`).
8. **라이트·다크 같은 굵기**: 글씨는 500, 메뉴·묶음 제목은 700, 글자 다듬기 `-webkit-font-smoothing: auto`.

## 2. 색

| 역할 | 변수 | 라이트 | 다크 |
|---|---|---|---|
| 강조(켠 스위치·고른 메뉴) | `--sk-accent` | `#d4472b` | `#ff7a5c` |
| 강조색 위 글자 | `--sk-accent-ink` | `#ffffff` | `#1f130f` (주황 위 흰 글씨가 안 보여서) |
| 보통 글자 | `--sk-ink` | `#1d1d1f` | `#e8e6e1` |
| 연한 글자·ⓘ | `--sk-muted` | `#77746d` | `#95928c` |
| 창 바탕 | `--sk-window` | `#f6f5f2` | `#222224` |
| 왼쪽 메뉴 바탕 | `--sk-sidebar` | `#efeeeb` | `#28282a` |
| 카드 | `--sk-card` | `#ffffff` | `#262628` |
| 선 | `--sk-line` | `#dcd9d2` | `#38383b` |
| 위험(초기화) | `--sk-danger` | `#d63a2f` | 같음 |
| 꺼진 스위치 | `--sk-switch-off` | `rgba(120,120,128,.32)` | 같음 |

**아이콘 바탕색 7가지**(흰 선 아이콘): 파랑 `#3b82f6` · 청록 `#14a3a0` · 주황 `#e8673f` · 보라 `#8b5cf6` · 초록 `#2fae5a` · 빨강 `#e5483d` · 회색 `#8e8e93`.
DropKick에서는 메뉴마다 한 색(화면 = 파랑·청록, 쓰기 = 주황, 단축키 = 보라, 저장 = 초록)을 쓰고, 단축키 탭처럼 줄이 많은 곳에는 아이콘을 넣지 않았다.

다른 프로그램의 색으로 바꾸려면 `settings-kit.css` 맨 위의 `--sk-*` 값만 바꾼다.

## 3. 글꼴과 크기

- 글꼴: `-apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Pretendard", sans-serif`
- 메뉴 제목 "설정" 15px · 오른쪽 머리 제목 17px · 묶음 제목 12px/700 · 줄 이름 13px/500 · 작은 설명 11.5px · ⓘ 말풍선 11.5px

## 4. 크기와 간격

| 부분 | 값 |
|---|---|
| 창 | 760 × 640(화면의 94% · 86%를 넘지 않음), 모서리 12px, 그림자 `0 20px 60px rgba(0,0,0,.35)` |
| 왼쪽 메뉴 | 폭 186px, 안쪽 여백 18px 10px, 오른쪽 경계선 1px |
| 메뉴 줄 | 높이 32px, 모서리 7px, 아이콘 22px, 사이 9px |
| 오른쪽 내용 | 안쪽 여백 24px, 내용 폭 최대 560px, 묶음 사이 18px |
| 카드 | 모서리 10px, 줄 좌우 여백 14px |
| 줄 | 최소 높이 44px(고르기 줄 38px), 아이콘 24px·모서리 6px, 사이 10px |
| 스위치 | 38 × 22, 손잡이 18px, 0.18초 |
| ⓘ | 14px 동그라미, 말풍선 최대 폭 260px |
| 펼침 목록·버튼 | 높이 26px, 모서리 6px |

## 5. 부품

### HTML로 쓸 때 (아무 프로그램)

`demo.html`에서 필요한 조각을 복사한다. 기본 뼈대:

```html
<link rel="stylesheet" href="settings-kit.css">

<section>
  <h3 class="settings-group-title">묶음 제목</h3>
  <div class="settings-card">
    <div class="settings-row">
      <div class="settings-row-main">
        <span class="settings-row-text">
          <span class="settings-row-label">줄 이름
            <span class="settings-info" tabindex="0" data-tip="첫 문장.&#10;둘째 문장.">i</span>
          </span>
          <span class="settings-row-sub">이름 아래 작은 설명 (없어도 됨)</span>
        </span>
        <div class="settings-row-control">
          <button class="settings-switch on" role="switch" aria-checked="true"><span class="settings-switch-knob"></span></button>
        </div>
      </div>
    </div>
  </div>
</section>
```

- 스위치를 켜고 끌 때는 `on` 클래스와 `aria-checked`를 함께 바꾼다.
- 색 아이콘을 넣는 줄은 `settings-row has-icon`, 첫 칸에 `<span class="settings-icon tone-blue"><svg …/></span>` (16×16 바탕에 선 1.5, 15px로 그림).
- ⓘ 설명은 `data-tip`에 넣고, 문장 사이에 `&#10;`(줄바꿈)을 넣으면 문장마다 한 줄이 된다. 오른쪽 끝에 있는 ⓘ는 `tip-left`를 붙여 왼쪽으로 펼친다.
- 위험한 줄(초기화)은 `settings-row danger`, 버튼은 `settings-btn danger`(확인 버튼은 `danger-solid`).
- 화면 테마 세 칸 스위치는 손잡이를 `translateX(0 / 28px / 56px)`로 옮긴다(`demo.html`의 스크립트 참고). 테마는 `<html data-theme="light|dark">`로 고정하고, 속성이 없으면 맥 설정을 따른다.

### 작은 대화상자 (왼쪽 메뉴 없이 같은 카드만)

바깥 상자에 `settings-mac-lite`, 묶음들을 `dialog-groups`로 감싼다.
여럿 중 하나 고르기는 `settings-choice` 카드 줄(왼쪽 동그라미가 고르면 주황), 줄 안 글 입력 칸은 `settings-input dialog-row-input`(이름 오른쪽을 꽉 채움).

### React로 쓸 때

`settingsUi.tsx`와 `settings-kit.css`를 함께 넣는다.

```tsx
<Group title="모양">
  <Row icon="line" tone="blue" label="현재 줄 강조" info="커서가 있는 줄에 옅은 배경을 보여 줘요.">
    <Switch checked={on} onChange={setOn} label="현재 줄 강조" />
  </Row>
  <Row label="글자 크기">
    <Popup value={size} onChange={setSize} label="글자 크기"
      options={[{ value: "s", label: "작게" }, { value: "m", label: "보통" }]} />
  </Row>
</Group>
```

| 부품 | 쓰임 |
|---|---|
| `Group` | 작은 제목(+ⓘ) + 둥근 카드. `footer`로 카드 아래 오른쪽에 글 링크 |
| `Row` | 한 줄. `icon`·`tone` 색 아이콘, `info` ⓘ, `sub` 이름 아래 작은 글, `children` 오른쪽 조작, `below` 줄 아래 넓은 칸, `danger` 빨간 이름 |
| `Switch` | 켜고 끄기 |
| `Popup` | 펼침 목록(맥 팝업 모양) |
| `Choice` | 여럿 중 하나 고르기 줄 |
| `Info` | ⓘ 설명(문장마다 줄바꿈은 `breakSentences`가 해 줌) |
| `SettingsIcon` | 색 바탕 아이콘. 아이콘 22가지(`theme`, `pen`, `keyboard`, `clock`, `trash` …) |

## 6. 문구 원칙 (DropKick에서 쓰는 말투)

- 쉬운 한국어, 존댓말 "~해요".
- 줄 이름은 짧게(2~6자), 설명은 꼭 필요할 때만 ⓘ에.
- 위험한 일(초기화·지우기)만 빨강, 누르기 전에 한 번 묻는다.

## 7. 주의

- `.settings-row-main:has(...)`는 최신 브라우저·macOS 웹뷰에서 된다(사파리 15.4 이상).
- 창을 끌어 옮기기, 탭 전환, 닫기 같은 동작은 프로그램마다 직접 붙인다. 이 키트는 모양만 담았다.
- DropKick은 MIT 라이선스라 다른 프로그램에 자유롭게 써도 된다.
