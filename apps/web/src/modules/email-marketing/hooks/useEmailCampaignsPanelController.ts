import { useRetryBlocked } from "@/shared/hooks/useRetryBlocked";
import { retryDeadline } from "@/core/errors/AppError";
import { useMemo, useState } from "react";

import { useTranslation } from "react-i18next";

import { dayRangeOf } from "@/shared/utils/date/dayRange";
import type {
  EmailCampaign,
  EmailCampaignStatus as Status,
} from "@/modules/email-marketing/domain/entities/EmailMarketing";

import {
  useEmailCampaignsQuery,
  useEmailQuotaQuery,
} from "@/modules/email-marketing/application/queries/useEmailCampaigns";
import { useEmailTemplatesQuery } from "@/modules/email-marketing/application/queries/useEmailTemplates";
import { filterCampaigns } from "@/modules/email-marketing/utils/campaignDisplay";

export const ALL = "all";

export interface EmailCampaignsPanelProps {
  onOpen: (campaign: EmailCampaign) => void;
  onNew?: () => void;
}
export function useEmailCampaignsPanelController({
  onOpen,
  onNew,
}: EmailCampaignsPanelProps) {
  const { t } = useTranslation("emailMarketing");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<Status | typeof ALL>(ALL);
  const [templateId, setTemplateId] = useState<string>(ALL);
  const [days, setDays] = useState<{ from: string | null; to: string | null }>({
    from: null,
    to: null,
  });
  const listQuery = useEmailCampaignsQuery();
  const retryBlocked = useRetryBlocked(retryDeadline(listQuery));
  const { data: campaigns, isPending, isError, refetch } = listQuery;
  const { data: templates = [] } = useEmailTemplatesQuery();
  const { data: quota } = useEmailQuotaQuery();

  const shown = useMemo(() => {
    const range = dayRangeOf(days.from, days.to);
    return filterCampaigns(campaigns ?? [], {
      search,
      status: status === ALL ? null : status,
      templateId: templateId === ALL ? null : templateId,
      sentFrom: range.from,
      sentTo: range.to,
    });
  }, [campaigns, search, status, templateId, days]);
  return {
    onOpen,
    onNew,
    t,
    search,
    setSearch,
    status,
    setStatus,
    templateId,
    setTemplateId,
    days,
    setDays,
    listQuery,
    retryBlocked,
    campaigns,
    isPending,
    isError,
    refetch,
    templates,
    quota,
    shown,
  };
}
