import { useLoadingPhase } from "@/design-system/motion";
import { DelayedSkeleton } from "./DelayedSkeleton";
import { Text } from "@chakra-ui/react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { DetailPageSkeleton } from "@/design-system/feedback/DetailPageSkeleton";

interface DetailPageGuardProps {
  isLoading: boolean;
  error?: unknown;
  entity: unknown;
  skeletonVariant?: "two-column" | "profile" | "single";
  errorMessage?: string;
  notFoundMessage?: string;
  children: ReactNode;
}

export function DetailPageGuard({
  isLoading,
  error,
  entity,
  skeletonVariant = "two-column",
  errorMessage,
  notFoundMessage,
  children,
}: DetailPageGuardProps) {
  const { t } = useTranslation("common");
  const phase = useLoadingPhase(isLoading && !entity, "detail");
  if (phase !== "ready") {
    return (
      <DelayedSkeleton phase={phase}>
        <DetailPageSkeleton variant={skeletonVariant} />
      </DelayedSkeleton>
    );
  }

  if (error) {
    return (
      <Text color="status.error.fg" textAlign="center" py={10}>
        {errorMessage ?? t("errors.loadError")}
      </Text>
    );
  }

  if (!entity) {
    return (
      <Text color="text.secondary" textAlign="center" py={10}>
        {notFoundMessage ?? t("errors.notFound")}
      </Text>
    );
  }

  return <>{children}</>;
}
