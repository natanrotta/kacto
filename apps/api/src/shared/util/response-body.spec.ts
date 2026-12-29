import { responseBytes, responseJson, responseText } from "./response-body";
it("counts decoded bytes and cancels before consuming a large body", async () => {
  let reads = 0;
  const cancel = vi.fn();
  const response = new Response(
    new ReadableStream<Uint8Array>({
      pull(controller) {
        reads++;
        controller.enqueue(new Uint8Array(32768));
      },
      cancel,
    }),
    { headers: { "content-length": "1" } },
  );
  await expect(responseBytes(response, 65536)).rejects.toThrow(RangeError);
  expect(reads).toBeLessThan(8);
  expect(cancel).toHaveBeenCalledOnce();
});
it("accepts the exact UTF-8 bound, an empty body, and JSON", async () => {
  await expect(responseText(new Response("á"), 2)).resolves.toEqual("á");
  await expect(responseText(new Response(null))).resolves.toEqual("");
  await expect(responseJson(Response.json({ ok: true }))).resolves.toEqual({
    ok: true,
  });
  await expect(responseJson(new Response("x".repeat(4194305)))).rejects.toThrow(
    RangeError,
  );
});
