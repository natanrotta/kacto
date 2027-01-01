import { DelayedSkeleton } from "@/design-system/feedback/DelayedSkeleton";
import { useLoadingPhase } from "@/design-system/motion";
import { Notice } from "@/design-system/feedback/Notice";
import { Button, Box, Flex, Skeleton, Stack, Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";

import { FiUser } from "@/design-system/foundations/icons";
import { EmptyState } from "@/design-system/feedback/EmptyState";
import type { ContactIdentities } from "@/modules/contacts/domain/entities/Contact";
import { useContactIdentitiesTabController } from "@/modules/contacts/hooks/useContactIdentitiesTabController";
import { formatCreatedDate } from "@/shared/utils/date/date";
import { formatPhoneDisplay } from "@/shared/utils/phone/phone";

type Identity = ContactIdentities["identities"][number];
type Merge = ContactIdentities["merges"][number];

const day = (iso: string) =>
  formatCreatedDate(iso, { day: "2-digit", month: "2-digit", year: "numeric" });

const shownValue = ({ type, value }: Identity) => {
  if (type === "phone") return formatPhoneDisplay(`+${value}`);
  return type.endsWith("_username") ? `@${value}` : value;
};

/** By which ids the channels recognize the contact, and the contacts that
 *  joined it: why a conversation is of this person. Read only. */
export function ContactIdentitiesTab(props: { contactId: string }) {
  const { t, query, recover, recovering } =
    useContactIdentitiesTabController(props);
  const phase = useLoadingPhase(query.isPending);

  if (phase !== "ready") {
    return (
      <DelayedSkeleton phase={phase}>
        <Stack gap="2" data-cy="contact-identities-loading">
          <Skeleton h="14" borderRadius="lg" />
          <Skeleton h="14" borderRadius="lg" />
        </Stack>
      </DelayedSkeleton>
    );
  }
  if (!query.data) {
    return (
      <EmptyState
        size="sm"
        icon={FiUser}
        title={t("identities.error.title")}
        description={t("identities.error.description")}
        actionLabel={t("identities.error.retry")}
        onAction={() => void query.refetch()}
      />
    );
  }
  const { identities, merges, marketingStoppedAt, review } = query.data;
  if (
    identities.length === 0 &&
    merges.length === 0 &&
    !marketingStoppedAt &&
    !review
  ) {
    return (
      <EmptyState
        size="sm"
        icon={FiUser}
        title={t("identities.empty.title")}
        description={t("identities.empty.description")}
      />
    );
  }
  return (
    <Stack gap="6">
      {review?.pending ? (
        <Notice tone="warning">
          {t("identities.pending", { total: review.pending })}
        </Notice>
      ) : null}
      {review?.recoverable ? (
        <Notice
          tone="info"
          action={
            <Button
              size="sm"
              variant="outline"
              loading={recovering}
              disabled={recovering}
              onClick={recover}
            >
              {t("identities.recover")}
            </Button>
          }
        >
          {t("identities.available", { total: review.recoverable })}
          {review.remaining
            ? " " + t("identities.remaining", { total: review.remaining })
            : null}
        </Notice>
      ) : null}
      {marketingStoppedAt ? (
        <Text textStyle="body" data-cy="contact-marketing-stopped">
          {t("identities.marketingStopped", { date: day(marketingStoppedAt) })}
        </Text>
      ) : null}
      {identities.length > 0 ? (
        <Stack gap="4">
          <Text textStyle="caption" color="text.secondary">
            {t("identities.description")}
          </Text>
          <Stack
            as="ul"
            gap="4"
            listStyleType="none"
            data-cy="contact-identities"
          >
            {identities.map((identity) => (
              <IdentityRow key={identity.id} identity={identity} />
            ))}
          </Stack>
        </Stack>
      ) : null}
      {merges.length > 0 ? (
        <Stack gap="4">
          <Text textStyle="body" fontWeight="semibold">
            {t("identities.merges.title")}
          </Text>
          <Stack as="ul" gap="3" listStyleType="none" data-cy="contact-merges">
            {merges.map((merge) => (
              <MergeRow key={merge.id} merge={merge} />
            ))}
          </Stack>
        </Stack>
      ) : null}
    </Stack>
  );
}

function IdentityRow({ identity }: { identity: Identity }) {
  const { t } = useTranslation(["contacts", "common"]);
  return (
    <Flex as="li" justify="space-between" gap="4" data-cy="contact-identity">
      <Box minW="0">
        <Text textStyle="body" fontWeight="semibold" wordBreak="break-all">
          {shownValue(identity)}
        </Text>
        <Text textStyle="caption" color="text.secondary">
          {t(`identities.types.${identity.type}`)}
          {" · "}
          {t(`common:deviceType.${identity.channel}`)}
        </Text>
      </Box>
      <Text textStyle="caption" color="text.muted" flexShrink={0}>
        {t("identities.since", { date: day(identity.since) })}
      </Text>
    </Flex>
  );
}

function MergeRow({ merge }: { merge: Merge }) {
  const { t } = useTranslation(["contacts", "common"]);
  return (
    <Box as="li" data-cy="contact-merge">
      <Text textStyle="body">
        {t(`identities.merges.${merge.kind}`, { date: day(merge.at) })}
      </Text>
      <Text textStyle="caption" color="text.secondary">
        {[
          merge.channel && t(`common:deviceType.${merge.channel}`),
          t("identities.merges.chats", { count: merge.chats }),
        ]
          .filter(Boolean)
          .join(" · ")}
      </Text>
    </Box>
  );
}
