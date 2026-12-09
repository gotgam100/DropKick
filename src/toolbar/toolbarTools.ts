/**
 * 도구 막대 오른쪽 버튼 고르기 (도구 막대 끝 ⋮ → "도구 막대 편집").
 * (작성 가이드는 도구가 아니라 도구 막대 왼쪽 문서 양식 옆에 늘 있다)
 * 어떤 버튼을 어떤 순서로 보일지 이 컴퓨터에 기억한다. (순수 함수, 저장만 localStorage)
 */

export type ToolId = "split" | "stats" | "pdf" | "structure" | "settings" | "focus" | "zoom";

export const TOOL_LABELS: Record<ToolId, string> = {
  split: "화면 나누기",
  stats: "통계",
  pdf: "PDF 내보내기",
  structure: "3막 구조",
  settings: "스크립트 설정",
  focus: "집중 모드",
  zoom: "화면 비율",
};

/** 편집 창에 처음 보이는 순서 */
export const ALL_TOOLS: readonly ToolId[] = ["split", "structure", "stats", "pdf", "settings", "focus", "zoom"];

/** 처음에 켜져 있는 도구 (화면 나누기 · 3막 구조 · 통계, 순서는 ALL_TOOLS) */
const DEFAULT_ON: ReadonlySet<ToolId> = new Set<ToolId>(["split", "structure", "stats"]);

/** 도구 막대에 한 번에 둘 수 있는 버튼 수 */
export const MAX_TOOLS = 7;

export type ToolEntry = { id: ToolId; on: boolean };

export const DEFAULT_TOOLBAR: readonly ToolEntry[] = ALL_TOOLS.map((id) => ({ id, on: DEFAULT_ON.has(id) }));

const isTool = (v: unknown): v is ToolId => typeof v === "string" && (ALL_TOOLS as readonly string[]).includes(v);

/** 저장된 값을 읽는다. 모르는 도구·겹친 도구는 버리고, 빠진 도구는 꺼진 채 끝에 붙이며, 켜진 것은 최대 7개 */
export function normalizeToolbar(raw: unknown): ToolEntry[] {
  if (!Array.isArray(raw)) return DEFAULT_TOOLBAR.map((t) => ({ ...t }));
  const out: ToolEntry[] = [];
  const seen = new Set<ToolId>();
  let onCount = 0;
  for (const item of raw) {
    const id = item && typeof item === "object" ? (item as { id?: unknown }).id : undefined;
    if (!isTool(id) || seen.has(id)) continue;
    seen.add(id);
    const on = (item as { on?: unknown }).on === true && onCount < MAX_TOOLS;
    if (on) onCount++;
    out.push({ id, on });
  }
  for (const id of ALL_TOOLS) if (!seen.has(id)) out.push({ id, on: false });
  return out;
}

/** 도구 막대에 보일 도구 (순서대로) */
export function visibleTools(entries: readonly ToolEntry[]): ToolId[] {
  return entries.filter((t) => t.on).map((t) => t.id);
}

/** 켜고 끄기. 이미 7개 켜져 있으면 더 켜지 않는다 */
export function toggleTool(entries: readonly ToolEntry[], id: ToolId): ToolEntry[] {
  const target = entries.find((t) => t.id === id);
  if (!target) return [...entries];
  if (!target.on && visibleTools(entries).length >= MAX_TOOLS) return [...entries];
  return entries.map((t) => (t.id === id ? { ...t, on: !t.on } : t));
}

/** from 자리의 도구를 to 자리로 옮긴다 */
export function moveTool(entries: readonly ToolEntry[], from: number, to: number): ToolEntry[] {
  const next = [...entries];
  if (from < 0 || from >= next.length) return next;
  const [item] = next.splice(from, 1);
  next.splice(Math.max(0, Math.min(to, next.length)), 0, item);
  return next;
}

const STORAGE_KEY = "dropkick.toolbar.v1";

export function loadToolbar(): ToolEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return normalizeToolbar(raw ? JSON.parse(raw) : null);
  } catch {
    return normalizeToolbar(null);
  }
}

export function saveToolbar(entries: readonly ToolEntry[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // 저장하지 못해도 이번 실행 동안은 그대로 쓴다.
  }
}

/**
 * 창이 좁아 도구 막대에서 가려진 도구 (도구 막대 끝 ⋯ 메뉴에 보인다).
 * 도구 칸은 줄바꿈 + overflow hidden이라, 첫 줄 아래로 밀려난 버튼이 가려진 것이다.
 * tops: 도구마다 칸 안에서의 세로 위치(offsetTop), firstRowTop: 첫 줄 위치. 순서는 도구 막대 순서대로 돌려준다.
 */
export function hiddenToolsOf(tools: readonly ToolId[], tops: ReadonlyMap<ToolId, number>, firstRowTop: number): ToolId[] {
  return tools.filter((id) => {
    const top = tops.get(id);
    return top !== undefined && top > firstRowTop + 4;
  });
}
