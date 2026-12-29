import { ListApiTokensUseCase } from "./list-api-tokens.use-case";
import { makeApiTokenData } from "@modules/account/test/api-token.factory";
import { InMemoryApiTokenRepository } from "@modules/account/test/in-memory-api-token.repository";

describe("ListApiTokensUseCase", () => {
  it("continues across revocation at a tied timestamp and refuses a foreign cursor", async () => {
    const tokens = new InMemoryApiTokenRepository();
    const sut = new ListApiTokensUseCase(tokens);
    for (let n = 0; n < 23; n++)
      await tokens.create(
        makeApiTokenData({
          accountId: "a",
          name: String(n),
          tokenHash: "secret" + n,
        }),
      );
    const first = await sut.execute("a");
    expect(first.items).toHaveLength(20);
    await tokens.revoke("a", first.items.at(-1)!.id);
    const cursor = first.meta.nextCursor!;
    await expect(sut.execute("b", { cursor })).rejects.toThrow();
    const last = await sut.execute("a", { cursor });
    expect(last.meta.nextCursor).toBeNull();
    expect(new Set([...first.items, ...last.items].map((t) => t.id)).size).toBe(
      23,
    );
  });

  it("lists only this account's active tokens, without their hash", async () => {
    const tokens = new InMemoryApiTokenRepository();
    const create = (accountId: string, name: string) =>
      tokens.create(
        makeApiTokenData({ accountId, name, tokenHash: `hash-${name}` }),
      );
    await create("a", "ativo");
    await tokens.revoke("a", (await create("a", "revogado")).id);
    await create("b", "outro");

    const result = await new ListApiTokensUseCase(tokens).execute("a");

    expect(result.items.map((token) => token.name)).toEqual(["ativo"]);
    expect(JSON.stringify(result)).not.toContain("hash-");
  });
});
