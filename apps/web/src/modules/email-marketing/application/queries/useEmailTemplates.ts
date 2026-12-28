import { useQuery } from "@tanstack/react-query";
import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";

/** The account's templates, the most recently edited first. */
export function useEmailTemplatesQuery() {
  return useQuery({
    queryKey: queryKeys.emailMarketing.templates(),
    queryFn: ({ signal }) => repositories.emailTemplates.list(signal),
  });
}

export function useEmailTemplateQuery(id: string | undefined) {
  return useQuery({
    queryKey: queryKeys.emailMarketing.template(id ?? ""),
    queryFn: ({ signal }) =>
      repositories.emailTemplates.getById(id as string, signal),
    enabled: Boolean(id),
  });
}
