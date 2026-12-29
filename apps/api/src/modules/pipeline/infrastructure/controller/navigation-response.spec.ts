import { Writable } from "node:stream";
import type { Request, Response } from "express";
import { PAGE_MEDIA_TYPE } from "@pingo/shared-types";
import { navigationResponse } from "./navigation-response";

it("joins groups across pages and streams an intact legacy envelope and reads only one page for a current dashboard", async () => {
  const chunks: string[] = [];
  const stream = new Writable({
    highWaterMark: 1,
    write(chunk, _encoding, done) {
      chunks.push(String(chunk));
      done();
    },
  });
  const res = Object.assign(stream, {
    status: () => res,
    type: vi.fn(() => res),
    vary: vi.fn(),
    json: vi.fn(),
  });
  const read = vi.fn(async ({ cursor }: { cursor?: string | undefined }) => ({
    items: (cursor
      ? [
          { id: "a", pipelines: [{ id: "2" }] },
          { id: "b", pipelines: [] },
        ]
      : [
          { id: "a", pipelines: [{ id: "1" }] },
        ]) as unknown as import("@pingo/shared-types").PipelineGroupWithPipelinesDTO[],
    meta: {
      mode: "cursor" as const,
      limit: 1,
      nextCursor: cursor ? null : "more",
    },
  }));
  await navigationResponse(
    { headers: {} } as Request,
    res as unknown as Response,
    read,
  );
  expect(JSON.parse(chunks.join(""))).toEqual({
    ok: true,
    data: [
      { id: "a", pipelines: [{ id: "1" }, { id: "2" }] },
      { id: "b", pipelines: [] },
    ],
  });
  expect(read).toHaveBeenCalledTimes(2);
  read.mockClear();
  await navigationResponse(
    { headers: { accept: PAGE_MEDIA_TYPE }, query: {} } as Request,
    res as unknown as Response,
    read,
  );
  expect(read).toHaveBeenCalledOnce();
  expect(res.vary).toHaveBeenCalledTimes(2);
  expect(res.type).toHaveBeenLastCalledWith(PAGE_MEDIA_TYPE);
  expect(res.json).toHaveBeenCalledWith(
    expect.objectContaining({
      data: expect.objectContaining({
        items: [{ id: "a", pipelines: [{ id: "1" }] }],
      }),
    }),
  );
});
