import { useMutation } from "@tanstack/react-query";
import { devRepositories } from "@/modules/development/di";
export function useImpersonateMutation() {
  const repo = devRepositories.auth;
  const impersonate = useMutation({
    mutationFn: (userId: string) => repo.impersonate(userId),
  });

  return impersonate;
}
