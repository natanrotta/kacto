import type { ComponentProps } from "react";
import { Button, Stack } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import {
  FiCheck,
  FiRotateCcw,
  FiSliders,
} from "@/design-system/foundations/icons";
import { PageIconTile } from "@/design-system/layout/PageIconTile";
import { AppModal } from "./AppModal";

type Props = Omit<
  ComponentProps<typeof AppModal>,
  "titleIcon" | "primaryActionIcon" | "isBodyFlush"
> & {
  onClear?: () => void;
};

/** For a group of filters. The caller owns the draft and applies it in one step. */
export function FilterModal({
  children,
  onClear,
  footerLeft,
  primaryActionLabel,
  ...props
}: Props) {
  const { t } = useTranslation("common");
  return (
    <AppModal
      size="lg"
      scrollBehavior="inside"
      {...props}
      titleIcon={<PageIconTile icon={FiSliders} />}
      isBodyFlush
      primaryActionLabel={primaryActionLabel ?? t("actions.applyFilters")}
      primaryActionIcon={<FiCheck aria-hidden />}
      footerLeft={
        onClear ? (
          <Button variant="ghost" onClick={onClear}>
            <FiRotateCcw aria-hidden />
            {t("actions.clear")}
          </Button>
        ) : (
          footerLeft
        )
      }
    >
      <Stack
        gap="4"
        bg="bg.subtle"
        px={{ base: "3", md: "5" }}
        py="5"
        minH="full"
      >
        {children}
      </Stack>
    </AppModal>
  );
}
