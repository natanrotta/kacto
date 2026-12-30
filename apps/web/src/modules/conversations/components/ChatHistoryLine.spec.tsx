import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import { renderWithProviders } from "@/test/render";
import { makeMessage } from "@/test/factories";
import { ChatHistoryLine } from "./ChatHistoryLine";
describe("ChatHistoryLine", () => {
  it.each([
    [{ kind: "sector", from: null, to: "Equipe" }, "Sem setor → Equipe"],
    [{ kind: "assignee", from: "Ana", to: null }, "Ana → Sem responsável"],
    [
      {
        kind: "status",
        pipeline: "Loja",
        dealId: "d",
        from: "OPEN",
        to: "WON",
      },
      "Em aberto → Ganho",
    ],
    [
      {
        kind: "stage",
        dealId: "d",
        fromPipeline: "Site",
        toPipeline: "Loja",
        from: "Base",
        to: "Final",
      },
      "Site › Base → Loja › Final",
    ],
  ] as const)("shows a read-only transition for %o", (event, label) => {
    const message = makeMessage({
      type: "dealId" in event ? "deal_event" : "event",
      content: { event },
    });
    const { container } = renderWithProviders(
      <ChatHistoryLine
        message={message}
        today={new Date()}
        startsDay={false}
      />,
    );
    expect(container).toHaveTextContent(label);
    expect(screen.queryByRole("button")).toBeNull();
  });
});
