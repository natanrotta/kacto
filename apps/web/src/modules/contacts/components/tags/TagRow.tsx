import { memo } from "react";
import {
  Box,
  Button,
  chakra,
  Flex,
  IconButton,
  Stack,
  Text,
} from "@chakra-ui/react";

import {
  PopoverBody,
  PopoverContent,
  PopoverRoot,
  PopoverTrigger,
} from "@/design-system/primitives/popover";

import { TagColorPicker } from "@/modules/contacts/components/tags/TagColorPicker";

import { tagColorToken } from "@/modules/contacts/utils/tagColors";

import { FormField } from "@/design-system/forms/FormField";
import {
  FiCheck,
  FiEdit2,
  FiTrash2,
  FiX,
} from "@/design-system/foundations/icons";

import { useTagRowController } from "@/modules/contacts/hooks/useTagRowController";
import type { TagRowProps } from "@/modules/contacts/hooks/useTagRowController";

/**
 * A tag of the tags modal: its color (a click opens the palette), its label and
 * how many contacts have it. It is renamed in place, and deleted after a
 * question in the row itself that says how many contacts lose it.
 */
export const TagRow = memo(function TagRow(props: TagRowProps) {
  const {
    tag,
    t,
    tc,
    mode,
    setMode,
    label,
    setLabel,
    error,
    setError,
    isPaletteOpen,
    setPaletteOpen,
    updateTag,
    deleteTag,
    impact,
    checking,
    startDelete,
    startEdit,
    handleRename,
    handleColor,
  } = useTagRowController(props);

  if (mode === "edit") {
    return (
      <chakra.form onSubmit={handleRename} data-cy="tag-row" py="1.5">
        <Flex gap="1.5" align="flex-start">
          <Stack flex="1" gap="0">
            <FormField
              aria-label={t("tags.label")}
              size="sm"
              value={label}
              onChange={(value) => {
                setLabel(value);
                setError(null);
              }}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  event.stopPropagation();
                  setMode("view");
                }
              }}
              error={error ?? undefined}
              maxLength={40}
              autoFocus
            />
          </Stack>
          <IconButton
            type="submit"
            size="sm"
            variant="outline"
            aria-label={tc("actions.save")}
            loading={updateTag.isPending}
          >
            <FiCheck />
          </IconButton>
          <IconButton
            size="sm"
            variant={"quiet" as "ghost"}
            aria-label={tc("actions.cancel")}
            onClick={() => setMode("view")}
          >
            <FiX />
          </IconButton>
        </Flex>
      </chakra.form>
    );
  }

  if (mode === "delete") {
    return (
      <Stack
        data-cy="tag-row"
        role="group"
        aria-label={t("tags.deleteTitle", { label: tag.label })}
        gap="2"
        my="1"
        p="3"
        borderRadius="lg"
        bg="status.error.bg"
        borderWidth="1px"
        borderColor="status.error.border"
      >
        <Text fontSize="sm" fontWeight="500">
          {t("tags.deleteTitle", { label: tag.label })}
        </Text>
        <Text fontSize="xs" color="text.secondary">
          {t("tags.deleteImpact", { count: impact })}
        </Text>
        <Flex gap="2" justify="flex-end">
          <Button size="xs" variant="ghost" onClick={() => setMode("view")}>
            {tc("actions.cancel")}
          </Button>
          <Button
            size="xs"
            variant={"danger" as "solid"}
            loading={deleteTag.isPending}
            onClick={() => deleteTag.mutate(tag.id)}
          >
            {t("actions.delete")}
          </Button>
        </Flex>
      </Stack>
    );
  }

  return (
    <Flex
      data-cy="tag-row"
      align="center"
      gap="3"
      py="2.5"
      className="group"
      minH="12"
    >
      <PopoverRoot
        open={isPaletteOpen}
        onOpenChange={({ open }) => setPaletteOpen(open)}
        positioning={{ placement: "bottom-start" }}
      >
        <PopoverTrigger asChild>
          <chakra.button
            type="button"
            aria-label={t("tags.changeColor", { label: tag.label })}
            flexShrink={0}
            boxSize="7"
            borderRadius="lg"
            transition="transform 150ms var(--chakra-easings-bounce)"
            _hover={{ transform: "scale(1.08)" }}
            _active={{ transform: "scale(0.94)" }}
            _focusVisible={{
              outline: "2px solid",
              outlineColor: "border.focus",
              outlineOffset: "2px",
            }}
          >
            <Box
              boxSize="full"
              borderRadius="inherit"
              bg={tagColorToken(tag.color)}
              aria-hidden
            />
          </chakra.button>
        </PopoverTrigger>
        {/* Inside the modal, which hides what is outside it. */}
        <PopoverContent w="min(19rem, calc(100vw - 4rem))" portalled={false}>
          <PopoverBody p="2">
            <TagColorPicker value={tag.color} onChange={handleColor} />
          </PopoverBody>
        </PopoverContent>
      </PopoverRoot>
      <Text flex="1" fontSize="sm" fontWeight="medium" truncate>
        {tag.label}
      </Text>
      <Text textStyle="numeric" fontSize="xs" color="text.muted">
        {t("tags.count", { count: tag.contactCount })}
      </Text>
      <Flex
        gap="0.5"
        opacity={0}
        transition="opacity 150ms"
        _groupHover={{ opacity: 1 }}
        _groupFocusWithin={{ opacity: 1 }}
        css={{ "@media (hover: none)": { opacity: 1 } }}
      >
        <IconButton
          size="xs"
          variant={"quiet" as "ghost"}
          aria-label={t("tags.rename", { label: tag.label })}
          disabled={checking}
          onClick={startEdit}
        >
          <FiEdit2 />
        </IconButton>
        <IconButton
          size="xs"
          variant={"quiet" as "ghost"}
          aria-label={t("tags.delete", { label: tag.label })}
          loading={checking}
          onClick={() => void startDelete()}
        >
          <FiTrash2 />
        </IconButton>
      </Flex>
    </Flex>
  );
});
