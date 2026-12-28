import { useRetryBlocked } from "@/shared/hooks/useRetryBlocked";
import { retryDeadline } from "@/core/errors/AppError";
import { useRecipientPage } from "@/modules/email-marketing/hooks/useRecipientPage";
import { useMemo, useState } from "react";

import { useTranslation } from "react-i18next";
import {
  EMAIL_CAMPAIGN_LIMITS,
  EMAIL_RECIPIENT_EVENT_TYPES,
} from "@pingo/shared-types";

import type { EmailCampaign } from "@/modules/email-marketing/domain/entities/EmailMarketing";
import {
  isRecipientEvent,
  useEmailRecipientsInfiniteQuery,
  type EmailRecipientFilter,
} from "@/modules/email-marketing/application/queries/useEmailCampaigns";

import { useRecipientColumns } from "@/modules/email-marketing/hooks/useRecipientColumns";
import { pageOf } from "@/modules/email-marketing/utils/recipientsPage";
import { useDebounce } from "@/shared/hooks/useDebounce";

export const ALL = "all";

export const PAGE_SIZE = 10;

const SEARCH_DEBOUNCE_MS = 300;
export function useEmailRecipientsTableController({
  campaign,
}: {
  campaign: EmailCampaign;
}) {
  const { t } = useTranslation("emailMarketing");
  const [filter, setFilter] = useState<EmailRecipientFilter | typeof ALL>(ALL);
  const [search, setSearch] = useState("");
  const term = useDebounce(
    search.trim().slice(0, EMAIL_CAMPAIGN_LIMITS.search),
    SEARCH_DEBOUNCE_MS,
  );
  const query = useEmailRecipientsInfiniteQuery(
    campaign.id,
    filter === ALL ? null : filter,
    term,
  );
  const { page, previous, next } = useRecipientPage(
    JSON.stringify([campaign.id, filter, term]),
  );
  const blocked = useRetryBlocked(retryDeadline(query));
  const rows = useMemo(
    () => query.data?.pages.flatMap((item) => item.recipients) ?? [],
    [query.data],
  );
  // Every recipient is known only without a filter, the API's own count.
  const total = filter === ALL && !term ? campaign.counts.total : rows.length;
  // A live update keeps only the first page loaded: a later page then shows
  // the last one on hand.
  const current = Math.min(
    page,
    Math.max(0, Math.ceil(rows.length / PAGE_SIZE) - 1),
  );
  const view = pageOf(
    rows.length,
    total,
    current,
    PAGE_SIZE,
    Boolean(query.hasNextPage),
  );
  const goNext = () =>
    next(
      current,
      (current + 1) * PAGE_SIZE >= rows.length && query.hasNextPage
        ? () => query.fetchNextPage()
        : undefined,
    );

  // What the campaign does not measure (the opens of raw text) is neither a
  // column nor a filter.
  const hasOpens = campaign.metrics.opened !== null;
  const hasClicks = campaign.metrics.clicked !== null;
  const events = EMAIL_RECIPIENT_EVENT_TYPES.filter(
    (type) =>
      (type !== "OPENED" || hasOpens) && (type !== "CLICKED" || hasClicks),
  );
  const columns = useRecipientColumns(
    filter !== ALL && isRecipientEvent(filter) ? filter : null,
    { hasOpens, hasClicks },
  );
  return {
    t,
    filter,
    setFilter,
    search,
    setSearch,
    query,
    previous,
    blocked,
    rows,
    total,
    current,
    view,
    goNext,
    events,
    columns,
  };
}
