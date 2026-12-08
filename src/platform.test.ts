import { describe, expect, it } from "vitest";
import { detectDevice, floatingSidebarFor } from "./platform";

const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)";
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148";
const OLD_IPAD = "Mozilla/5.0 (iPad; CPU OS 12_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148";

describe("detectDevice", () => {
  it("맥은 desktop", () => {
    expect(detectDevice({ userAgent: MAC, maxTouchPoints: 0 })).toBe("desktop");
  });
  it("아이패드는 맥과 같은 이름이라도 터치가 있으면 ipad", () => {
    expect(detectDevice({ userAgent: MAC, maxTouchPoints: 5 })).toBe("ipad");
    expect(detectDevice({ userAgent: OLD_IPAD, maxTouchPoints: 5 })).toBe("ipad");
  });
  it("아이폰은 iphone", () => {
    expect(detectDevice({ userAgent: IPHONE, maxTouchPoints: 5 })).toBe("iphone");
  });
});

describe("floatingSidebarFor", () => {
  it("아이패드 미니 가로 폭에서만 띄운다", () => {
    expect(floatingSidebarFor("ipad", 1133)).toBe(true);
    expect(floatingSidebarFor("ipad", 1194)).toBe(false);
    expect(floatingSidebarFor("ipad", 1376)).toBe(false);
  });
  it("맥은 창이 좁아도 띄우지 않는다", () => {
    expect(floatingSidebarFor("desktop", 900)).toBe(false);
  });
});
