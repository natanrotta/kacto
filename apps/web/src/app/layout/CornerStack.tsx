import { useMatch } from "react-router-dom";
import { ROUTE_PATHS } from "@/app/router/RoutePaths";
import {
  useEffect,
  useRef,
  useCallback,
  useState,
  type PropsWithChildren,
} from "react";
import { Box, Button, Stack, Text, useMediaQuery } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { FiActivity } from "@/design-system/foundations/icons";
import {
  PopoverRoot,
  PopoverTrigger,
  PopoverContent,
  PopoverTitle,
  PopoverHeader,
  PopoverCloseTrigger,
} from "@/design-system/primitives/popover";
import {
  BackgroundWorkContext,
  AfterWorkCloseContext,
  type WorkSummary,
} from "@/shared/hooks/useBackgroundWork";
import { WIDE_SHELL_QUERY } from "@/shared/constants/layout";

export function CornerStack({ children }: PropsWithChildren) {
  const inInbox = !!useMatch(ROUTE_PATHS.inbox);
  const [isWide] = useMediaQuery([WIDE_SHELL_QUERY], { ssr: false });
  const { t } = useTranslation("contacts");
  const [items, set] = useState<Record<string, WorkSummary>>({});
  const [open, setOpen] = useState(false);
  const nextOverlay = useRef<(() => void) | null>(null);
  const afterClose = useCallback((next: () => void) => {
    nextOverlay.current = next;
    setOpen(false);
  }, []);
  const publish = useCallback(
    (id: string, work: WorkSummary | null) =>
      set((prev) => {
        const next = { ...prev };
        if (work) next[id] = work;
        else delete next[id];
        return next;
      }),
    [],
  );
  const list = Object.values(items);
  const count = list.reduce((n, item) => n + item.count, 0);
  const active = list.reduce((n, item) => n + item.active, 0);
  useEffect(() => {
    if (!count) setOpen(false);
  }, [count]);
  const label =
    count === 1
      ? list[0]?.title
      : active > 1
        ? t("queue.active", { count: active })
        : t("queue.operations", { count });
  return (
    <BackgroundWorkContext.Provider value={publish}>
      <Box
        {...(inInbox
          ? {
              alignSelf: "flex-end",
              flexShrink: 0,
              mt: count ? 2 : 0,
            }
          : {
              position: "fixed" as const,
              zIndex: "sticky",
              right: isWide ? 6 : 3,
              bottom: isWide ? 6 : "calc(env(safe-area-inset-bottom) + 76px)",
            })}
        data-cy="corner-stack"
      >
        <PopoverRoot
          open={open && count > 0}
          onExitComplete={() => {
            const next = nextOverlay.current;
            nextOverlay.current = null;
            next?.();
          }}
          onOpenChange={(e) => setOpen(e.open)}
          positioning={{ placement: "top-end", strategy: "fixed" }}
          lazyMount={false}
          unmountOnExit={false}
        >
          <PopoverTrigger asChild>
            <Button
              size="sm"
              variant="outline"
              bg="bg.surface"
              boxShadow="shadow.toast"
              borderRadius="full"
              hidden={!count}
              maxW="min(340px, calc(100vw - 24px))"
              data-cy="background-work"
            >
              <FiActivity />
              <Text as="span" truncate>
                {label}
              </Text>
            </Button>
          </PopoverTrigger>
          <PopoverContent
            w={{ base: "calc(100vw - 24px)", sm: "340px" }}
            aria-label={t("queue.title")}
          >
            <PopoverHeader pe={10}>
              <PopoverTitle>{t("queue.title")}</PopoverTitle>
              <PopoverCloseTrigger aria-label={t("queue.close")} />
            </PopoverHeader>
            <Stack
              gap={2}
              maxH="min(60dvh, 480px)"
              overflowY="auto"
              overscrollBehavior="contain"
            >
              <AfterWorkCloseContext.Provider value={afterClose}>
                {children}
              </AfterWorkCloseContext.Provider>
            </Stack>
          </PopoverContent>
        </PopoverRoot>
      </Box>
    </BackgroundWorkContext.Provider>
  );
}
