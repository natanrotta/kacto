import { SelectAccountUseCase } from "./select-account.use-case";
it("requires a live session and a current membership", async () => {
  const select = vi
    .fn()
    .mockResolvedValueOnce(false)
    .mockResolvedValueOnce(true);
  const useCase = new SelectAccountUseCase({ select });
  await expect(useCase.execute(undefined, "u", "a")).rejects.toMatchObject({
    statusCode: 401,
  });
  expect(select).not.toHaveBeenCalled();
  await expect(useCase.execute("s", "u", "b")).rejects.toMatchObject({
    statusCode: 401,
  });
  await useCase.execute("s", "u", "a");
  expect(select).toHaveBeenLastCalledWith("s", "u", "a");
});
