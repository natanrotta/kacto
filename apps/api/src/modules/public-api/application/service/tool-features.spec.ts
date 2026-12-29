import { PLATFORM_FEATURES } from "@pingo/shared-types";
import { MCP_TOOLS } from "@modules/public-api/infrastructure/provider/mcp-catalog";
import { allowsTool } from "./tool-features";
describe("MCP feature coverage", () => {
  it("requires an explicit rule for every catalog entry", () => {
    expect(
      MCP_TOOLS.filter(
        (t) => !allowsTool(PLATFORM_FEATURES, t.name, t.readOnly),
      ).map((t) => t.name),
    ).toEqual([]);
    expect(allowsTool(PLATFORM_FEATURES, "unknown", true)).toBe(false);
  });
  it("distinguishes transports, resources and writes", () => {
    const keys = ["PUBLIC_API", "MCP", "CONTACTS"];
    expect(allowsTool(keys, "contacts_list", true)).toBe(true);
    expect(allowsTool(keys, "contacts_create", false)).toBe(false);
    expect(allowsTool(keys, "deals_list", true)).toBe(false);
    expect(allowsTool(["MCP", "CONTACTS"], "contacts_list", true)).toBe(false);
  });
  it("offers scoped reads to single-channel accounts", () => {
    const base = ["PUBLIC_API", "MCP", "INBOX", "DEVICES"];
    for (const name of [
      "reports_response_time",
      "reports_unanswered",
      "devices_stats",
      "devices_list",
      "devices_capabilities",
      "chats_list",
      "chats_transcript",
      "messages_search",
      "messages_list",
      "messages_status",
    ]) {
      expect(allowsTool(base, name, true)).toBe(false);
      expect(allowsTool([...base, "WHATSAPP_QR"], name, true)).toBe(true);
    }
    expect(
      allowsTool([...base, "WHATSAPP_QR", "CONTACTS"], "contacts_chats", true),
    ).toBe(true);
    expect(
      allowsTool(
        [...base, "WHATSAPP_QR", "AI_ACTIONS"],
        "messages_send",
        false,
      ),
    ).toBe(false);
  });
  it("offers the marketplace to who may apply some kind of model", () => {
    const offered = (...keys: string[]) =>
      [
        allowsTool(
          ["PUBLIC_API", "MCP", ...keys],
          "marketplace_models_get",
          true,
        ),
        allowsTool(
          ["PUBLIC_API", "MCP", ...keys],
          "marketplace_models_apply",
          false,
        ),
      ].join();
    for (const key of ["PIPELINE", "CONTACTS", "TAGS", "EMAIL_MARKETING"]) {
      expect(offered(key)).toBe("true,false");
      expect(offered(key, "AI_ACTIONS")).toBe("true,true");
    }
    // The agents of the catalog are only for an ADMIN, on the dashboard.
    expect(offered("AI_ACTIONS")).toBe("false,false");
    expect(offered("INBOX", "AI_ACTIONS")).toBe("false,false");
  });

  it("offers the log to who reads any module it tells about", () => {
    const base = ["PUBLIC_API", "MCP"];
    for (const key of ["CONTACTS", "PIPELINE", "INBOX", "AI_ACTIONS"])
      expect(allowsTool([...base, key], "events_list", true)).toBe(true);
    expect(allowsTool([...base, "TAGS"], "events_list", true)).toBe(false);
  });
});
