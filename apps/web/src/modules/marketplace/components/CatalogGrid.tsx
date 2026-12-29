import { Box, Grid, Stack, Text } from "@chakra-ui/react";

import { LoadMoreFooter } from "@/design-system/feedback/LoadMoreFooter";

import { ModelCard } from "@/modules/marketplace/components/ModelCard";
import { useCatalogGridController } from "@/modules/marketplace/hooks/useCatalogGridController";
import { BATCH } from "@/modules/marketplace/hooks/useCatalogGridController";
import type { CatalogGridProps } from "@/modules/marketplace/hooks/useCatalogGridController";

export function CatalogGrid(props: CatalogGridProps) {
  const { onOpen, limit, setLimit, grid, groups, total } =
    useCatalogGridController(props);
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
