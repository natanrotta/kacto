import { memo, type ReactNode } from "react";
import { chakra, Flex } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { FiX } from "@/design-system/foundations/icons";

interface TagProps {
  children: ReactNode;
  /** A leading glyph or logo, 12px. */
  icon?: ReactNode;
  tint?: { background: string; ink: string };
  /** Shows an × that removes the tag (an active filter). */
  onRemove?: () => void;
  /** The accessible name of the × (defaults to "Remover <children>"). */
  removeLabel?: string;
}

/**
 * A small chip that names a category, a scope or an
 * active filter. Contact labels can supply a tint from their palette.
 */
export const Tag = memo(function Tag({
  children,
  icon,
  tint,
  onRemove,
  removeLabel,
}: TagProps) {
  const { t } = useTranslation("common");
  return (
    <Flex
      as="span"
      data-cy="tag"
      display="inline-flex"
      align="center"
      gap="5px"
      h="5"
      pl="7px"
      pr={onRemove ? "2px" : "7px"}
      borderRadius="sm"
      bg={tint?.background ?? "bg.hover"}
      color={tint?.ink ?? "text.secondary"}
      textStyle="tag"
      whiteSpace="nowrap"
      maxW="full"
    >
      {icon ? (
        <chakra.span
          display="inline-flex"
          alignItems="center"
          justifyContent="center"
          boxSize="3"
          flexShrink={0}
          aria-hidden
        >
          {icon}
        </chakra.span>
      ) : null}
      <chakra.span overflow="hidden" textOverflow="ellipsis">
        {children}
      </chakra.span>
      {onRemove ? (
        <chakra.button
          type="button"
          onClick={onRemove}
          aria-label={
            removeLabel ??
            t("tag.remove", {
              name: typeof children === "string" ? children : "",
            })
          }
          display="grid"
          placeItems="center"
          boxSize="4"
          borderRadius="2xs"
          color="text.muted"
          transition="background-color 150ms ease, color 150ms ease"
          _hover={{ bg: "bg.active", color: "text.primary" }}
          _focusVisible={{ outline: "2px solid", outlineColor: "border.brand" }}
        >
          <FiX width={10} height={10} aria-hidden />
        </chakra.button>
      ) : null}
    </Flex>
  );
});
