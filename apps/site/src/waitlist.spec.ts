import { joinWaitlist, readUtm, phoneNumber } from "./waitlist";

const lead = {
  name: "Ana Silva",
  email: "ana@example.org",
  phone: "+5511988881234",
  source: "hero",
} as const;

describe("waitlist request", () => {
  it("only sends the known campaign parameters", () => {
    expect(readUtm("?token=private&email=ana&other=1")).toBeUndefined();
    expect(
      readUtm(
        "?utm_source=rede&utm_term=%00&utm_medium=&utm_campaign=" +
          "x".repeat(300),
      ),
    ).toEqual({ source: "rede", campaign: "x".repeat(150) });
  });
  it("accepts DDD and international numbers", () => {
    expect(phoneNumber("(11) 98888-1234")).toBe(lead.phone);
    expect(phoneNumber("+1 202-555-0117")).toBe("+12025550117");
    expect(phoneNumber("foo 11988881234")).toBeUndefined();
  });
  it.each([
    [200, "<html>site</html>", "failed"],
    [200, '{"ok":false}', "failed"],
    [500, '{"ok":true,"data":null}', "failed"],
    [422, "", "invalid"],
    [429, "", "limited"],
  ] as const)(
    "does not confirm a failure (%s %s)",
    async (status, body, result) => {
      vi.stubGlobal(
        "fetch",
        vi.fn().mockResolvedValue(new Response(body, { status })),
      );
      expect(await joinWaitlist(lead)).toBe(result);
    },
  );
  it("uses the configured API origin and never sends account credentials", async () => {
    vi.stubEnv("VITE_API_URL", "https://api.example.org/api/");
    const request = vi
      .fn()
      .mockResolvedValue(Response.json({ ok: true, data: null }));
    vi.stubGlobal("fetch", request);
    expect(await joinWaitlist(lead)).toBe("saved");
    expect(request).toHaveBeenCalledWith(
      "https://api.example.org/api/public/site-leads",
      expect.objectContaining({ method: "POST", credentials: "omit" }),
    );
  });

  it("aborts a stalled POST", async () => {
    vi.useFakeTimers();
    try {
      vi.stubGlobal(
        "fetch",
        (_url: string, { signal }: RequestInit) =>
          new Promise((_resolve, reject) =>
            signal?.addEventListener("abort", () => reject(signal.reason)),
          ),
      );
      const pending = joinWaitlist(lead);
      await vi.advanceTimersByTimeAsync(10000);
      expect(await pending).toBe("failed");
    } finally {
      vi.useRealTimers();
    }
  });
});
