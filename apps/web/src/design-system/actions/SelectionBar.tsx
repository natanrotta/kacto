import type { ReactNode } from "react";
import {
  chakra,
  Flex,
  IconButton,
  Portal,
  Text,
  useMediaQuery,
} from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { FiX } from "@/design-system/foundations/icons";
import { RAIL_WIDTH, WIDE_SHELL_QUERY } from "@/shared/constants/layout";

interface SelectionBarProps {
  label: string;
  count: number;
  onClear: () => void;
  isBusy?: boolean;
  dataCy?: string;
  children: ReactNode;
}

/** Floating actions for the current selection, above the mobile navigation.
 * Give each action an accessible label and wrap its compact caption in data-caption. */
export function SelectionBar({
  label,
  count,
  onClear,
  isBusy,
  dataCy,
  children,
}: SelectionBarProps) {
  const { t } = useTranslation("common");
  const [wide] = useMediaQuery([WIDE_SHELL_QUERY], { ssr: false });
  if (!count) return null;
  return (
    <Portal>
      <Flex
        position="fixed"
        insetInlineStart={wide ? RAIL_WIDTH : 0}
        insetInlineEnd="0"
        bottom={wide ? "6" : "calc(72px + env(safe-area-inset-bottom))"}
        zIndex="sticky"
        justify="center"
        px="3"
        pointerEvents="none"
      >
        <Flex
          role="region"
          aria-label={label}
          data-cy={dataCy}
          animationStyle="kacto-rise-in"
          animationDuration="200ms"
          pointerEvents="auto"
          align="center"
          justify="center"
          gap={{ base: "0.5", md: "1" }}
          wrap="wrap"
          p="2"
          maxW="full"
          css={{
            "& button": {
              _focusVisible: {
                outlineColor: "text.onBrand",
                outlineOffset: "1px",
              },
            },
            "& button:not([data-destructive])": {
              color: "text.onBrand",
              _hover: { bg: "bg.brand.solid-hover" },
              _expanded: { bg: "bg.brand.solid-active" },
              _active: { bg: "bg.brand.solid-active" },
            },
            "@media (max-width: 1100px)": {
              "& button": {
                width: "36px",
                height: "36px",
                padding: 0,
                minWidth: "0",
              },
              "& [data-caption], & button > svg:last-child:not(:first-child)": {
                display: "none",
              },
            },
          }}
          bg="bg.brand.solid"
          borderWidth="1px"
          borderColor="bg.brand.solid-hover"
          borderRadius="2xl"
          boxShadow="xl"
        >
          <Flex
            align="center"
            px={{ base: "2", md: "2.5" }}
            me="1"
            minH="8"
            bg="bg.surface"
            color="text.brand"
            borderRadius="lg"
          >
            <Text
              fontSize="sm"
              fontWeight="semibold"
              aria-live="polite"
              textStyle="numeric"
            >
              <chakra.span hideBelow="md">
                {t("selection.selected", { count })}
              </chakra.span>
              <chakra.span
                hideFrom="md"
                aria-label={t("selection.selected", { count })}
              >
                {count}
              </chakra.span>
            </Text>
          </Flex>
          {children}
          <IconButton
            size="sm"
            variant="ghost"
            aria-label={t("selection.clear")}
            title={t("selection.clear")}
            disabled={isBusy}
            onClick={onClear}
          >
            <FiX />
          </IconButton>
        </Flex>
      </Flex>
    </Portal>
  );
}
