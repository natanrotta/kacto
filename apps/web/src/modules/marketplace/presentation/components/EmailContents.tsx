import { Flex, Text } from "@chakra-ui/react";
import { renderEmailSubject } from "@pingo/shared-types";
import { useTranslation } from "react-i18next";
import { useMyEmailData } from "@/modules/email-marketing";
import type { MarketplaceModel } from "@/modules/marketplace/domain/entities/MarketplaceModel";
import { emailShapeOf } from "@/modules/marketplace/presentation/utils/emailShape";
import { StatusBadge } from "@/shared/components/ui/StatusBadge";

interface EmailContentsProps {
  model: MarketplaceModel;
}

/** A model of e-mails at a glance: its format, what it is for, and the
 *  subject, as the user would get it, or how long the series is. */
export function EmailContents({ model }: EmailContentsProps) {
  const { t } = useTranslation("marketplace");
  const me = useMyEmailData();
  const { emails = [], intent } = model;
  const shape = emailShapeOf(model);
  return (
    <>
      <Flex align="center" gap="2">
        {shape ? (
          <StatusBadge
            status="neutral"
            label={t(
              shape === "series" ? "emails.series" : `emails.shapes.${shape}`,
            )}
            hideDot
          />
        ) : null}
        {intent ? (
          <Text textStyle="caption" color="text.muted">
            {t(`emails.intents.${intent}`)}
          </Text>
        ) : null}
      </Flex>
      <Text textStyle="caption" color="text.secondary" lineClamp={2}>
        {shape === "series"
          ? t("emails.length", {
              count: emails.length,
              days: emails[emails.length - 1]?.day,
            })
          : renderEmailSubject(emails[0]?.subject ?? "", me)}
      </Text>
    </>
  );
}
