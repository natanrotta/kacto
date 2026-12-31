import type { PipelineRetirementDTO } from "@kacto/shared-types";
import { apiClient } from "./api-client";

/** Approve only the current snapshot of the pipeline created by this test. */
export async function retireTestPipeline(path: string) {
  const { revision } = await apiClient.get<PipelineRetirementDTO>(
    path + "/retirement",
  );
  await apiClient.delete(path + "?" + new URLSearchParams({ revision }));
}
