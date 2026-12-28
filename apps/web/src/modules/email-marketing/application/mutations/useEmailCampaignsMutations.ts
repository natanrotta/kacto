import { useMutation, useQueryClient } from "@tanstack/react-query";

import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";
import { useErrorHandler } from "@/core/query/useErrorHandler";

import type { EmailCampaignCommand } from "@/modules/email-marketing/domain/repositories/EmailCampaignRepository";
import type { CreateEmailCampaignInput } from "@/modules/email-marketing/domain/entities/EmailMarketing";

/** Every list, count and the quota move with a campaign. */
function useRefreshCampaigns() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({
        queryKey: queryKeys.emailMarketing.campaigns(),
      }),
      queryClient.invalidateQueries({
        queryKey: queryKeys.emailMarketing.quota(),
      }),
      // "N campanhas" on the templates.
      queryClient.invalidateQueries({
        queryKey: queryKeys.emailMarketing.templates(),
        exact: true,
      }),
      // The contacts' filter by campaign.
      queryClient.invalidateQueries({
        queryKey: queryKeys.contacts.campaignOptions(),
      }),
    ]);
}

export function useCreateEmailCampaignMutation() {
  const refresh = useRefreshCampaigns();
  const { handleError } = useErrorHandler();
  return useMutation({
    mutationFn: (input: CreateEmailCampaignInput) =>
      repositories.emailCampaigns.create(input),
    onSuccess: refresh,
    onError: (error) => handleError(error),
  });
}

export function useScheduleEmailCampaignMutation() {
  const refresh = useRefreshCampaigns();
  const { handleError } = useErrorHandler();
  return useMutation({
    mutationFn: ({ id, scheduledAt }: { id: string; scheduledAt: string }) =>
      repositories.emailCampaigns.schedule(id, scheduledAt),
    onSuccess: refresh,
    onError: (error) => handleError(error),
  });
}

/** Start, send now, cancel the schedule, pause, resume, cancel. */
export function useEmailCampaignCommandMutation() {
  const refresh = useRefreshCampaigns();
  const { handleError } = useErrorHandler();
  return useMutation({
    mutationFn: ({
      id,
      command,
    }: {
      id: string;
      command: EmailCampaignCommand;
    }) => repositories.emailCampaigns.run(id, command),
    onSuccess: refresh,
    onError: (error) => handleError(error),
  });
}
