import { useRef, useState } from "react";
import { Box, Grid, Stack, Text } from "@chakra-ui/react";
import {
  MARKETPLACE_AGENT_PROFILES,
  type MarketplaceKind,
} from "@pingo/shared-types";
import { useTranslation } from "react-i18next";
import type { MarketplaceModel } from "@/modules/marketplace/domain/entities/MarketplaceModel";
import {
  EMAIL_SHAPES,
  emailShapeOf,
} from "@/modules/marketplace/presentation/utils/emailShape";
import { LoadMoreFooter } from "@/shared/components/ui/LoadMoreFooter";
import { useCascade } from "@/shared/lib/motion";
import { ModelCard } from "./ModelCard";

const BATCH = 20;

interface CatalogGridProps {
  models: MarketplaceModel[];
  kind: MarketplaceKind | "all";
  onOpen: (key: string, configure?: boolean) => void;
}

export function CatalogGrid({ models, kind, onOpen }: CatalogGridProps) {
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
    (node) => Array.from(node.querySelectorAll("ul > li")).slice(limit - BATCH),
    { y: 9, durationMs: 235 },
  );
  const groups = sections();
  const total = groups.reduce((sum, group) => sum + group.models.length, 0);
  let remaining = limit;
  return (
    <Stack ref={grid} gap="9">
      {groups.map(({ models, ...section }, index) => {
        if (!models.length || remaining <= 0) return null;
        const visible = models.slice(0, remaining);
        remaining -= visible.length;
        return (
          <CatalogSection
            key={index}
            {...section}
            models={visible}
            onOpen={onOpen}
          />
        );
      })}
      {limit < total && (
        <LoadMoreFooter
          key={limit}
          hideButton
          isLoading={false}
          failed={false}
          onLoadMore={() => setLimit(limit + BATCH)}
        />
      )}
    </Stack>
  );
}

function CatalogSection({
  title,
  help,
  models,
  onOpen,
}: Omit<CatalogGridProps, "kind"> & { title?: string; help?: string }) {
  return (
    <Stack as="section" gap="4">
      {title && (
        <Box>
          <Text as="h2" fontWeight="semibold" fontSize="xl">
            {title}
          </Text>
          {help && (
            <Text mt="1" fontSize="sm" color="text.muted">
              {help}
            </Text>
          )}
        </Box>
      )}
      <Grid
        as="ul"
        listStyleType="none"
        templateColumns="repeat(auto-fill,minmax(min(100%, 260px), 1fr))"
        gap="4"
      >
        {models.map((model) => (
          <Box as="li" key={model.key} minW="0">
            <ModelCard model={model} onOpen={onOpen} />
          </Box>
        ))}
      </Grid>
    </Stack>
  );
}
