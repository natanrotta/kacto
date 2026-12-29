import { memo, type ReactNode } from "react";
import { Box, Button, Flex, Grid, Stack, Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { renderEmailSubject } from "@kacto/shared-types";
import type { EmailTemplate } from "@/modules/email-marketing/domain/entities/EmailMarketing";
import { EmailMissingVariables } from "@/modules/email-marketing/components/EmailMissingVariables";
import { EmailPlaceholders } from "@/modules/email-marketing/components/EmailPlaceholders";
import { EmailPreview } from "@/modules/email-marketing/components/EmailPreview";

import { type NewCampaignState } from "@/modules/email-marketing/utils/newCampaign";

import { useCampaignReviewStepController } from "@/modules/email-marketing/hooks/useCampaignReviewStepController";

const ReviewRow = memo(function ReviewRow({
  label,
  value,
  onEdit,
  dataCy,
}: {
  label: string;
  value: ReactNode;
  onEdit: () => void;
  dataCy: string;
}) {
  const { t } = useTranslation("emailMarketing");
  return (
    <Flex
      align="center"
      gap="3"
      py="3"
      borderBottomWidth="1px"
      borderColor="border.subtle"
      data-cy={dataCy}
    >
      <Text fontSize="sm" color="text.muted" w="110px" flexShrink={0}>
        {label}
      </Text>
      <Box flex="1" minW={0} fontSize="sm" fontWeight="500">
        {value}
      </Box>
      <Button
        size="xs"
        variant="ghost"
        onClick={onEdit}
        aria-label={`${t("newCampaign.edit")} ${label}`}
      >
        {t("newCampaign.edit")}
      </Button>
    </Flex>
  );
});

/** The summary of a new campaign, with the e-mail as it is sent (with the
 *  member's data) and who has nothing for a variable of it. */
export function CampaignReviewStep(props: {
  state: NewCampaignState;
  template: EmailTemplate | null;
  onEdit: (index: number) => void;
}) {
  const { state, template, onEdit, t, connection, when, count, me, audience } =
    useCampaignReviewStepController(props);

  return (
    <Grid
      templateColumns={{ base: "1fr", md: "minmax(0, 5fr) minmax(0, 6fr)" }}
      gap="5"
    >
      <Box>
        <ReviewRow
          label={t("newCampaign.review.name")}
          value={state.name.trim()}
          onEdit={() => onEdit(0)}
          dataCy="email-review-name"
        />
        <ReviewRow
          label={t("newCampaign.review.when")}
          value={when}
          onEdit={() => onEdit(0)}
          dataCy="email-review-when"
        />
        <ReviewRow
          label={t("newCampaign.review.template")}
          value={
            <>
              <Text truncate>{template?.name ?? "—"}</Text>
              {template ? (
                <Text
                  fontSize="xs"
                  color="text.muted"
                  fontWeight="400"
                  truncate
                >
                  {template.subject}
                </Text>
              ) : null}
            </>
          }
          onEdit={() => onEdit(0)}
          dataCy="email-review-template"
        />
        <ReviewRow
          label={t("newCampaign.review.recipients")}
          value={t("newCampaign.review.contacts", { count })}
          onEdit={() => onEdit(1)}
          dataCy="email-review-recipients"
        />
        <Text fontSize="xs" color="text.muted" pt="3">
          {t("newCampaign.review.skipped")}
        </Text>
        <Stack pt="3" gap="3">
          <EmailPlaceholders template={template} />
          <EmailMissingVariables missing={audience?.missingVariables ?? []} />
        </Stack>
      </Box>
      <Stack
        gap="0"
        borderWidth="1px"
        borderColor="border.subtle"
        borderRadius="lg"
        overflow="hidden"
      >
        <Box
          px="3"
          py="2"
          bg="bg.sunken"
          borderBottomWidth="1px"
          borderColor="border.subtle"
          fontSize="xs"
        >
          {connection ? (
            <Text color="text.secondary" truncate>
              {t("newCampaign.review.from", {
                name: state.fromName.trim() || connection.fromName,
                email: connection.fromEmail,
              })}
            </Text>
          ) : null}
          {state.replyTo.trim() ? (
            <Text color="text.secondary" truncate>
              {t("newCampaign.review.replyTo", {
                email: state.replyTo.trim(),
              })}
            </Text>
          ) : null}
          <Text fontWeight="500" truncate>
            {template ? renderEmailSubject(template.subject, me) : ""}
          </Text>
        </Box>
        {template ? (
          <EmailPreview
            body={template}
            contact={me}
            title={t("newCampaign.review.preview")}
            height="360px"
          />
        ) : null}
      </Stack>
    </Grid>
  );
}
