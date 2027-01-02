import { useLoadingPhase } from "@/design-system/motion";
import { DelayedSkeleton } from "@/design-system/feedback/DelayedSkeleton";
import { useState } from "react";

import { Button, Skeleton, Stack, Text } from "@chakra-ui/react";
import { retryDeadline } from "@/core/errors/AppError";
import { LoadMoreFooter } from "@/design-system/feedback/LoadMoreFooter";
import { SelectField } from "@/design-system/forms/SelectField";
import { formatDateTime } from "@/shared/utils/date/date";
import { ChatDealEditor } from "./ChatDealEditor";
import { useContactDealsTabController } from "@/modules/contacts";
import type { Contact, TagWithCount } from "@/modules/contacts";

export function ChatDeals(props: {
  contact: Contact;
  chatId?: string;
  tags: TagWithCount[];
  areTagsLoaded: boolean;
  now: number;
  selectedId?: string | null;
  onSelect?: (id: string) => void;
}) {
  const [local, setLocal] = useState<string | null>(null);
  const chosen = props.selectedId ?? local;
  const setChosen = props.onSelect ?? setLocal;
  const { t, query } = useContactDealsTabController({
    contactId: props.contact.id,
    now: props.now,
    inChat: true,
  });
  // The API pages newest first (created_at, id). Keep the selection across refreshes.
  const deals = query.data?.pages.flatMap((page) => page.deals) ?? [];
  const current = deals.find((deal) => deal.id === chosen) ?? deals[0];
  const phase = useLoadingPhase(query.isPending);
  if (phase !== "ready")
    return (
      <DelayedSkeleton phase={phase}>
        <Skeleton h="32" />
      </DelayedSkeleton>
    );
  if (query.isError && !query.data)
    return (
      <Button variant="outline" onClick={() => void query.refetch()}>
        {t("deals.error.retry")}
      </Button>
    );
  if (!current) return <Text color="text.muted">{t("deals.empty.title")}</Text>;
  return (
    <Stack gap="3">
      <SelectField
        searchable
        data-cy="chat-deal-select"
        aria-label={t("form.tabs.deals")}
        value={current.id}
        onChange={setChosen}
        options={deals.map((deal) => ({
          value: deal.id,
          label: [
            deal.pipelineName,
            deal.stageName,
            ...(deals.some(
              (other) =>
                other.id !== deal.id &&
                other.pipelineId === deal.pipelineId &&
                other.stageId === deal.stageId,
            )
              ? [formatDateTime(deal.createdAt)]
              : []),
          ]
            .filter(Boolean)
            .join(" · "),
        }))}
      />
      {query.hasNextPage && (
        <LoadMoreFooter
          failed={query.isFetchNextPageError}
          isLoading={query.isFetching}
          retryAt={retryDeadline(query)}
          onLoadMore={() => void query.fetchNextPage({ cancelRefetch: false })}
        />
      )}
      <ChatDealEditor key={current.id} {...props} selected={current} />
    </Stack>
  );
}
