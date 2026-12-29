import { Box } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";

interface BrandMarkProps {
  decorative?: boolean;
}

export function BrandMark({ decorative = false }: BrandMarkProps) {
  const { t } = useTranslation("common");

  const alt = decorative ? "" : t("platform.name");
  return (
    <Box position="relative" boxSize="36px" flexShrink={0}>
      <img src="/kacto-icon.svg" width={36} height={36} alt={alt} />
    </Box>
  );
}
