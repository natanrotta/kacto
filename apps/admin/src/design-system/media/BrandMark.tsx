import { Image, type ImageProps } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { useColorModeValue } from "@/design-system/primitives/color-mode";

interface BrandLogoProps {
  variant?: "full" | "crm";
  /** For a permanently dark background, such as the account menu. */
  reversed?: boolean;
  width?: ImageProps["width"];
}

/** Both views share the same lettering and cactus. The CRM view extends
 *  the artboard to the right while preserving the baseline. */
export function BrandLogo({
  variant = "full",
  reversed,
  width = "150px",
}: BrandLogoProps) {
  const { t } = useTranslation("common");
  const dark = useColorModeValue(false, true);
  const logo = (reversed ?? dark) ? "/kacto-logo.svg" : "/kacto-logo-light.svg";
  const crm = variant === "crm";
  return (
    <Image
      src={logo + (crm ? "#crm" : "#motion")}
      alt={t("platform.name")}
      w={width}
      aspectRatio={crm ? 1984 / 487 : 1574 / 487}
    />
  );
}

interface BrandMarkProps {
  decorative?: boolean;
  size?: number;
}

export function BrandMark({ decorative = false, size = 36 }: BrandMarkProps) {
  const { t } = useTranslation("common");

  const alt = decorative ? "" : t("platform.name");
  return (
    <Image
      src="/kacto-icon.svg#motion"
      boxSize={`${size}px`}
      alt={alt}
      objectFit="contain"
      flexShrink={0}
    />
  );
}
