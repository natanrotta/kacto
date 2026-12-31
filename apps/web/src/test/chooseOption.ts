import { onTestFinished } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

export async function openSelect(trigger: HTMLElement) {
  // Floating UI checks the viewport and all clipping ancestors for detachment.
  for (
    let node: HTMLElement | null = trigger;
    node;
    node = node.parentElement
  ) {
    const element = node;
    if (element.clientWidth) continue;
    Object.defineProperties(element, {
      clientWidth: { configurable: true, value: 1024 },
      clientHeight: { configurable: true, value: 768 },
    });
    onTestFinished(() => {
      Reflect.deleteProperty(element, "clientWidth");
      Reflect.deleteProperty(element, "clientHeight");
    });
  }
  trigger.getBoundingClientRect = () => new DOMRect(40, 40, 220, 32);
  await userEvent.click(trigger);
  const list = await screen.findByRole("listbox");
  const focusTarget = within(list).queryByRole("textbox") ?? list;
  await waitFor(() => expect(focusTarget).toHaveFocus());
  return within(list);
}

export async function chooseOption(
  trigger: HTMLElement,
  name: string | RegExp,
) {
  const list = await openSelect(trigger);
  await userEvent.click(await list.findByRole("option", { name }));
  await waitFor(() =>
    expect(trigger).toHaveAttribute("aria-expanded", "false"),
  );
}
