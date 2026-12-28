import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ScoreSheet } from "@/components/ScoreSheet";
import { TWINKLE } from "@/data/scores";

describe("ScoreSheet 四层谱面", () => {
  it("简谱与歌词逐字水平对齐，并渲染六线谱 × 拨弦位", () => {
    const { container } = render(<ScoreSheet score={TWINKLE} currentIndex={0} />);

    const jp0 = container.querySelector('[data-testid="jianpu-0"] text');
    const ly0 = container.querySelector('[data-testid="lyric-0"]');
    expect(jp0?.getAttribute("x")).toBeTruthy();
    expect(ly0?.getAttribute("x")).toBe(jp0?.getAttribute("x"));
    expect(container.querySelectorAll('[data-testid^="tab-event-"]').length).toBeGreaterThan(0);
    expect(screen.getAllByText("×").length).toBeGreaterThan(0);
  });

  it("底部简谱可在数字与 Do Re Mi 之间切换", () => {
    const { container } = render(<ScoreSheet score={TWINKLE} />);

    const textBefore = container.querySelector('[data-testid="jianpu-0"]')?.textContent ?? "";
    expect(textBefore).toContain("1");

    fireEvent.click(screen.getByTestId("jianpu-mode-solfege"));
    const textAfter = container.querySelector('[data-testid="jianpu-0"]')?.textContent ?? "";
    expect(textAfter).toContain("Do");

    fireEvent.click(screen.getByTestId("jianpu-mode-number"));
    expect(container.querySelector('[data-testid="jianpu-0"]')?.textContent ?? "").toContain("1");
  });

  it("第二行及以后的谱面仍画在各自 SVG 的可视范围内", () => {
    const { container } = render(<ScoreSheet score={TWINKLE} />);
    const svgs = Array.from(container.querySelectorAll("svg")).filter((svg) =>
      (svg.getAttribute("viewBox") ?? "").startsWith("0 0 714"),
    );
    // 小星星 12 小节，每行 4 小节，共 3 行
    expect(svgs.length).toBe(3);
    svgs.forEach((svg) => {
      const width = Number(svg.getAttribute("width"));
      expect(svg.querySelectorAll('[data-testid^="tab-event-"]').length).toBeGreaterThan(0);
      const xs = Array.from(svg.querySelectorAll('[data-testid^="jianpu-"] text')).map((el) =>
        Number(el.getAttribute("x")),
      );
      expect(xs.length).toBeGreaterThan(0);
      expect(Math.min(...xs)).toBeGreaterThan(0);
      expect(Math.max(...xs)).toBeLessThan(width);
    });
  });

  it("点击六线谱事件可定位到对应音符", () => {
    let jumped = -1;
    const { getByTestId } = render(
      <ScoreSheet score={TWINKLE} onNoteClick={(i) => (jumped = i)} />,
    );
    fireEvent.click(getByTestId("tab-event-0-1"));
    expect(jumped).toBe(0);
  });
});