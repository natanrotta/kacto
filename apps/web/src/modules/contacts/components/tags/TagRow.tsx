import { memo, useLayoutEffect, useRef } from "react";
import {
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

import { TagChip } from "./TagChip";
import { ActionMenu } from "@/design-system/actions/ActionMenu";
import { MAX_TAG_LABEL } from "@/modules/contacts/utils/contactTags";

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
  const trigger = useRef<HTMLButtonElement>(null);
  const previous = useRef(mode);
  useLayoutEffect(() => {
    if (previous.current !== "view" && mode === "view")
      trigger.current?.focus();
    previous.current = mode;
  }, [mode]);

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
              maxLength={MAX_TAG_LABEL}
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
          <Button
            autoFocus
            size="xs"
            variant="ghost"
            onClick={() => setMode("view")}
          >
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
    <Flex data-cy="tag-row" align="center" gap="2" py="2" minH="12">
      <PopoverRoot
        lazyMount
        unmountOnExit
        open={isPaletteOpen}
        onOpenChange={({ open }) => setPaletteOpen(open)}
        positioning={{
          placement: "bottom-start",
          strategy: "fixed",
          hideWhenDetached: true,
        }}
      >
        <PopoverTrigger asChild>
          <chakra.button
            type="button"
            aria-label={t("tags.changeColor", { label: tag.label })}
            title={tag.label}
            display="flex"
            alignItems="center"
            minW="0"
            minH="8"
            borderRadius="md"
            _hover={{ bg: "bg.hover" }}
            _focusVisible={{
              outline: "2px solid",
              outlineColor: "border.focus",
              outlineOffset: "2px",
            }}
          >
            <TagChip color={tag.color} label={tag.label} />
          </chakra.button>
        </PopoverTrigger>
        {/* Inside the modal, which hides what is outside it. */}
        <PopoverContent w="min(19rem, calc(100vw - 4rem))" portalled={false}>
          <PopoverBody p="2">
            <TagColorPicker value={tag.color} onChange={handleColor} />
          </PopoverBody>
        </PopoverContent>
      </PopoverRoot>
      <Text
        ms="auto"
        flexShrink={0}
        textStyle="numeric"
        fontSize="xs"
        color="text.secondary"
      >
        {t("tags.count", { count: tag.contactCount })}
      </Text>
      <ActionMenu
        triggerRef={trigger}
        portalled={false}
        triggerLabel={t("table.actions", { name: tag.label })}
        disabled={checking || updateTag.isPending}
        items={[
          {
            label: t("tags.rename", { label: tag.label }),
            icon: FiEdit2,
            onClick: startEdit,
          },
          {
            label: t("tags.delete", { label: tag.label }),
            icon: FiTrash2,
            isDanger: true,
            onClick: () => void startDelete(),
          },
        ]}
      />
    </Flex>
  );
});
