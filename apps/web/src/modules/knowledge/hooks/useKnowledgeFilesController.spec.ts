import { act, renderHook } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { useKnowledgeFilesController } from "./useKnowledgeFilesController";

const mutate = vi.hoisted(() => vi.fn());
vi.mock("@chakra-ui/react", () => ({ useBreakpointValue: () => false }));
vi.mock("@/shared/hooks/useConfirm", () => ({ useConfirm: () => ({}) }));
vi.mock("../application/queries/useKnowledge", () => ({
  useKnowledgeQuery: () => ({
    files: {},
    save: { mutate },
    remove: {},
    retry: {},
  }),
}));
it("prevents duplicate submissions and aborts the HTTP upload on cancel or unmount", () => {
  const { result, unmount } = renderHook(() =>
    useKnowledgeFilesController({ account: "a" }),
  );
  const file = new File(["text"], "example.txt");
  act(() => result.current.setUpload("new"));
  act(() => {
    result.current.sendFile(file);
    result.current.sendFile(file);
  });
  expect(mutate).toHaveBeenCalledTimes(1);
  const [{ signal }, callbacks] = mutate.mock.calls[0]!;
  expect(signal.aborted).toBe(false);
  act(() => result.current.closeUpload());
  expect(signal.aborted).toBe(true);
  act(() => result.current.setUpload({ id: "b", name: "a.pdf" }));
  act(() => result.current.sendFile(file));
  act(() => callbacks.onSuccess());
  expect(result.current.upload).toEqual({ id: "b", name: "a.pdf" });
  const [next] = mutate.mock.calls[1]!;
  expect(next.id).toBe("b");
  unmount();
  expect(next.signal.aborted).toBe(true);
});
