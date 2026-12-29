import { act, renderHook } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { useModulesPageController } from "./useModulesPageController";
const { preview, commit, showError } = vi.hoisted(() => ({
  preview: vi.fn(),
  commit: vi.fn(),
  showError: vi.fn(),
}));
vi.mock("@/core/di/repositories", () => ({
  repositories: { platform: { preview, commit } },
}));
vi.mock("@/shared/hooks/useNotify", () => ({
  useNotify: () => ({ showError }),
}));
const current: NonNullable<
  ReturnType<typeof useModulesPageController>["account"]
> = {
  accountId: "a",
  name: "Active",
  version: 1,
  selected: ["CONTACTS"],
  rollbackKeys: ["CONTACTS"],
  added: [],
  removed: [],
  inactive: [],
  affectedMembers: 0,
  affectedInvitations: 0,
};
beforeEach(() => {
  vi.resetAllMocks();
});
it("deduplicates lookups, requires confirmation for removals and clears stale decisions", async () => {
  preview
    .mockResolvedValueOnce(current)
    .mockResolvedValueOnce({ ...current, selected: [], removed: ["CONTACTS"] });
  const { result } = renderHook(useModulesPageController);
  act(() => result.current.identify(" a "));
  await act(async () => {
    await Promise.all([result.current.load(), result.current.load()]);
  });
  expect(preview).toHaveBeenCalledTimes(1);
  expect(preview).toHaveBeenCalledWith("a");
  act(() => result.current.toggle("CONTACTS", false));
  await act(async () => {
    await result.current.preview();
  });
  expect(preview).toHaveBeenLastCalledWith("a", []);
  expect(result.current.canSave).toBe(false);
  await act(async () => {
    await result.current.save();
  });
  expect(commit).not.toHaveBeenCalled();
  act(() => result.current.setConfirmed(true));
  expect(result.current.canSave).toBe(true);
  act(() => result.current.rollback());
  expect(result.current.keys).toEqual(["CONTACTS"]);
  expect(result.current.confirmed).toBe(false);
  expect(result.current.canSave).toBe(false);
});
it("rejects a newer account version before committing", async () => {
  preview
    .mockResolvedValueOnce(current)
    .mockResolvedValueOnce({ ...current, version: 2 });
  const { result } = renderHook(useModulesPageController);
  act(() => result.current.identify("a"));
  await act(async () => {
    await result.current.load();
  });
  act(() => result.current.toggle("PIPELINE", true));
  await act(async () => {
    await result.current.preview();
  });
  expect(showError).toHaveBeenCalled();
  expect(result.current.account).toBeUndefined();
  expect(result.current.canSave).toBe(false);
  expect(commit).not.toHaveBeenCalled();
});
