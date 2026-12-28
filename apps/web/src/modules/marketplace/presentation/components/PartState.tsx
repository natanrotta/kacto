import { Flex } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import type { MarketplacePart } from "@/modules/marketplace/domain/entities/MarketplaceModel";
import { FiCheck } from "@/shared/components/icons";
import { StatusBadge } from "@/shared/components/ui/StatusBadge";

interface PartStateProps {
  part: MarketplacePart;
  isApplied: boolean;
}

/** New, already there, or just created. */
export function PartState({ part, isApplied }: PartStateProps) {
  const { t } = useTranslation("marketplace");
  // The words agree with the piece ("Nova" etiqueta, "Novo" motivo).
  const context = part.type;
  if (!part.isNew)
    return <StatusBadge status="neutral" label={t("part.exists")} hideDot />;
  if (!isApplied)
    return (
      <StatusBadge status="info" label={t("part.new", { context })} hideDot />
    );
  return (
    <Flex align="center" gap="1" textStyle="caption" color="status.success.fg">
      <FiCheck aria-hidden />
      {t("part.created", { context })}
    </Flex>
  );
}
