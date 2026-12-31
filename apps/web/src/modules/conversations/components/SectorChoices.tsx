import { moveOptionFocus } from "@/design-system/forms/optionFocus";
import { Box, Button, Flex } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { useOptionSearch } from "@/design-system/forms/useOptionSearch";
import { OptionSearch } from "@/design-system/forms/OptionSearch";
import { LoadingIndicator } from "@/design-system/feedback/LoadingIndicator";
import { LoadMoreFooter } from "@/design-system/feedback/LoadMoreFooter";
import { retryDeadline } from "@/core/errors/AppError";
import { useSectors } from "../application/queries/useSectors";
import { Choice } from "./InboxFilterChoice";
import { SectorIcon } from "./SectorIcon";

const CHOICE = "button[aria-pressed]:not(:disabled)";

export function SectorChoices({
  current,
  onChoose,
  includeAll = false,
}: {
  current: string | undefined;
  onChoose: (id?: string) => void;
  includeAll?: boolean;
}) {
  const { t } = useTranslation("conversations");
  const search = useOptionSearch();
  const { query, items, searching } = useSectors(search.term, true);
  const all = includeAll && search.matches(t("sector.all"));
  const none = search.matches(t("sector.none"));
  return (
    <Box
      onKeyDownCapture={(event) => {
        moveOptionFocus(event, CHOICE);
        if (
          event.key === "Enter" &&
          event.target instanceof HTMLInputElement &&
          !event.nativeEvent.isComposing
        ) {
          event.preventDefault();
          event.stopPropagation();
          event.currentTarget.querySelector<HTMLElement>(CHOICE)?.click();
        }
      }}
    >
      <OptionSearch
        search={search}
        empty={!all && !none && !searching && query.isSuccess && !items.length}
      />
      {all && (
        <Choice selected={!current} onClick={() => onChoose()}>
          {t("sector.all")}
        </Choice>
      )}
      {none && (
        <Choice
          selected={current === "none"}
          onClick={() => onChoose("none")}
          icon={<SectorIcon />}
        >
          {t("sector.none")}
        </Choice>
      )}
      {searching || query.isPending ? (
        <Flex p="3" justify="center">
          <LoadingIndicator size="sm" />
        </Flex>
      ) : query.isError && !query.data ? (
        <Button size="sm" variant="ghost" onClick={() => void query.refetch()}>
          {t("common:actions.retry")}
        </Button>
      ) : (
        items.map((s) => (
          <Choice
            key={s.id}
            selected={current === s.id}
            onClick={() => onChoose(s.id)}
            icon={<SectorIcon sector={s} />}
          >
            {s.name}
          </Choice>
        ))
      )}
      {!searching && query.hasNextPage && (
        <LoadMoreFooter
          failed={query.isFetchNextPageError}
          retryAt={retryDeadline(query)}
          isLoading={query.isFetching}
          onLoadMore={() => void query.fetchNextPage({ cancelRefetch: false })}
        />
      )}
    </Box>
  );
}
