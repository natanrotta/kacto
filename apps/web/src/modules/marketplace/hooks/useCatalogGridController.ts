import { INFINITE_PAGE_SIZE } from "@kacto/shared-types";
import { useRef, useState } from "react";

import {
  MARKETPLACE_AGENT_PROFILES,
  type MarketplaceKind,
} from "@kacto/shared-types";
import { useTranslation } from "react-i18next";
import type { MarketplaceModel } from "@/modules/marketplace/domain/entities/MarketplaceModel";
import {
  EMAIL_SHAPES,
  emailShapeOf,
} from "@/modules/marketplace/utils/emailShape";

import { MOTION, useCascade } from "@/design-system/motion";

export const BATCH = INFINITE_PAGE_SIZE;

export interface CatalogGridProps {
  models: MarketplaceModel[];
  kind: MarketplaceKind | "all";
  onOpen: (key: string, configure?: boolean) => void;
}
export function useCatalogGridController({
  models,
  kind,
  onOpen,
}: CatalogGridProps) {
  const { t } = useTranslation("marketplace");
  const sections = () => {
    switch (kind) {
      case "customFields":
        return (["contact", "deal"] as const).map((record) => ({
          title: t(`records.${record}`),
          models: models.filter(({ fieldTemplates }) =>
            fieldTemplates?.some((template) => template.record === record),
          ),
        }));
      case "emails":
        return EMAIL_SHAPES.map((shape) => ({
          title: t(`emails.shapes.${shape}`),
          help: t(`emails.shapeHelp.${shape}`),
          models: models.filter((model) => emailShapeOf(model) === shape),
        }));
      case "agents":
        return MARKETPLACE_AGENT_PROFILES.map((profile) => ({
          title: t(`agents.profiles.${profile}`),
          help: t(`agents.profileHelp.${profile}`),
          models: models.filter(
            ({ agents }) => agents?.[0]?.profile === profile,
          ),
        }));
      default:
        return [{ models }];
    }
  };
  // Reveal the sections in reading order. Loading each section independently
  // would insert cards above a reader who has already reached the next one.
  const [limit, setLimit] = useState(BATCH);
  const grid = useRef<HTMLDivElement>(null);
  useCascade(
    grid,
    limit,
    // Filters remount the first batch to reset pagination. Only new batches enter.
    (node) =>
      limit === BATCH
        ? []
        : Array.from(node.querySelectorAll("ul > li")).slice(limit - BATCH),
    { y: 4, opacity: 0.6, durationMs: MOTION.base },
  );
  const groups = sections();
  const total = groups.reduce((sum, group) => sum + group.models.length, 0);

  return { onOpen, limit, setLimit, grid, groups, total };
}
