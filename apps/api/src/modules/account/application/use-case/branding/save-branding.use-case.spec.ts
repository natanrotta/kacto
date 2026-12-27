import { DEFAULT_BRANDING } from "@pingo/shared-types";
import { SaveBrandingUseCase } from "./save-branding.use-case";

it("persists a reset only for the active account", async () => {
  const save = vi.fn();
  const update = new SaveBrandingUseCase({ find: vi.fn(), save });
  expect(await update.execute("b", DEFAULT_BRANDING)).toEqual(DEFAULT_BRANDING);
  expect(save).toHaveBeenCalledWith("b", DEFAULT_BRANDING);
});
