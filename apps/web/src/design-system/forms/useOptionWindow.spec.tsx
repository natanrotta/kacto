import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { useOptionWindow } from "./useOptionWindow";
function Options({ count, search = "" }: { count: number; search?: string }) {
  const items = Array.from({ length: count }, (_, i) => i);
  const view = useOptionWindow(items, search, 36, undefined, (n) => n === 9999);
  return (
    <div role="listbox" {...view.list}>
      {view.rows.map((n) => (
        <button
          key={n}
          type="button"
          data-option-row=""
          role="option"
          aria-selected={n === 9998}
          disabled={n === 9999}
          {...view.position(n)}
        >
          {n}
        </button>
      ))}
      {view.remaining > 0 && (
        <div aria-hidden style={{ height: view.remaining }} />
      )}
    </div>
  );
}
it("keeps small lists intact and limits the DOM after page five", () => {
  const { rerender } = render(<Options count={100} />);
  expect(screen.getAllByRole("option")).toHaveLength(100);
  const list = screen.getByRole("listbox");
  list.scrollTop = 3200;
  rerender(<Options count={120} />);
  expect(screen.getAllByRole("option")).toHaveLength(40);
  expect(screen.getByText("90")).toBeInTheDocument();
  rerender(<Options count={20} />);
  expect(screen.getAllByRole("option")).toHaveLength(20);
});
it("focuses unmounted options, skips disabled choices and resets on search", () => {
  const { rerender } = render(<Options count={10000} />);
  const first = screen.getByText("0");
  first.focus();
  fireEvent.keyDown(first, { key: "End" });
  const last = screen.getByText("9998");
  expect(last).toHaveFocus();
  expect(last).toHaveAttribute("aria-setsize", "10000");
  expect(last).toHaveAttribute("aria-posinset", "9999");
  expect(last).toHaveAttribute("aria-selected", "true");
  fireEvent.keyDown(last, { key: "Home" });
  expect(screen.getByText("0")).toHaveFocus();
  const root = screen.getByRole("listbox");
  fireEvent.scroll(root, { target: { scrollTop: 180000 } });
  expect(screen.getByText("5000")).toBeInTheDocument();
  rerender(<Options count={200} search="novo" />);
  expect(root.scrollTop).toBe(0);
  expect(screen.getByText("0")).toBeInTheDocument();
});
