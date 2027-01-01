import { memo } from "react";
import { Button, chakra, Icon } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import {
  MenuContent,
  MenuItem,
  MenuRoot,
  MenuTrigger,
} from "@/design-system/primitives/menu";
import type { TagWithCount } from "@/modules/contacts/domain/entities/Contact";
import { TagDot } from "@/modules/contacts/components/tags/TagDot";
import { BulkTemplateModal } from "@/modules/custom-fields";
import { SelectionBar } from "@/design-system/actions/SelectionBar";
import {
  FiTag,
  FiPlus,
  FiXCircle,
  FiLink,
  FiUnlink,
  FiChevronDown,
  FiTrash2,
} from "@/design-system/foundations/icons";
import { useBulkActionsBarController } from "@/modules/contacts/hooks/useBulkActionsBarController";
import type { BulkActionsBarProps } from "@/modules/contacts/hooks/useBulkActionsBarController";

export const BulkActionsBar = memo(function BulkActionsBar(
  props: BulkActionsBarProps,
) {
  const {
    kind,
    ids,
    canTag,
    children,
    onDone,
    tags,
    isBusy,
    onAddTag,
    onRemoveTag,
    onDelete,
    onClear,
    t,
    fields,
    modal,
    setModal,
    prefix,
  } = useBulkActionsBarController(props);

  return (
    <>
      <SelectionBar
        label={t(kind === "contact" ? "bulk.label" : "bulk.deals")}
        dataCy={prefix + "-bulk-bar"}
        count={ids.size}
        isBusy={isBusy}
        onClear={onClear}
      >
        <MenuRoot positioning={{ placement: "top-start" }}>
          <MenuTrigger asChild>
            <Button
              size="sm"
              variant="ghost"
              aria-label={fields("record.templates")}
              title={fields("record.templates")}
              disabled={isBusy}
              data-cy={prefix + "-bulk-templates"}
            >
              <FiLink />
              <chakra.span data-caption="">
                {fields("record.templates")}
              </chakra.span>
              <Icon boxSize={3}>
                <FiChevronDown />
              </Icon>
            </Button>
          </MenuTrigger>
          <MenuContent>
            <MenuItem value="link" onClick={() => setModal("link")}>
              <FiLink />
              {fields("record.link")}
            </MenuItem>
            <MenuItem value="unlink" onClick={() => setModal("unlink")}>
              <FiUnlink />
              {fields("bulk.unlink")}
            </MenuItem>
          </MenuContent>
        </MenuRoot>
        {canTag ? (
          <>
            <TagActionMenu
              label={t("bulk.addTag")}
              tags={tags}
              disabled={isBusy}
              onPick={onAddTag}
              dataCy={prefix + "-bulk-add-tag"}
            />
            <TagActionMenu
              remove
              label={t("bulk.removeTag")}
              tags={tags}
              disabled={isBusy}
              onPick={onRemoveTag}
              dataCy={prefix + "-bulk-remove-tag"}
            />
          </>
        ) : null}
        {children}
        <Button
          size="sm"
          variant="ghost"
          data-destructive=""
          bg="bg.surface"
          color="status.error.fg"
          _hover={{ bg: "status.error.bg", color: "status.error.fg" }}
          _active={{ bg: "status.error.bg" }}
          aria-label={t("bulk.delete")}
          title={t("bulk.delete")}
          onClick={onDelete}
          disabled={isBusy}
        >
          <FiTrash2 />
          <chakra.span data-caption="">{t("bulk.delete")}</chakra.span>
        </Button>
      </SelectionBar>
      {modal ? (
        <BulkTemplateModal
          action={modal}
          ids={ids}
          kind={kind}
          onClose={() => setModal(null)}
          onDone={onDone}
        />
      ) : null}
    </>
  );
});

interface TagActionMenuProps {
  remove?: boolean;
  label: string;
  tags: TagWithCount[];
  disabled: boolean;
  onPick: (tagId: string) => void;
  dataCy: string;
}

function TagActionMenu({
  remove,
  label,
  tags,
  disabled,
  onPick,
  dataCy,
}: TagActionMenuProps) {
  const { t } = useTranslation("contacts");
  return (
    <MenuRoot positioning={{ placement: "top-start" }}>
      <MenuTrigger asChild>
        <Button
          size="sm"
          variant="ghost"
          disabled={disabled}
          data-cy={dataCy}
          aria-label={label}
          title={label}
        >
          <chakra.span position="relative" display="inline-flex" aria-hidden>
            <FiTag />
            <Icon
              position="absolute"
              bottom="-2px"
              right="-3px"
              bg="bg.brand.solid"
              borderRadius="full"
              boxSize="10px"
            >
              {remove ? <FiXCircle /> : <FiPlus />}
            </Icon>
          </chakra.span>
          <chakra.span data-caption="">{label}</chakra.span>
          <Icon boxSize={3} aria-hidden>
            <FiChevronDown />
          </Icon>
        </Button>
      </MenuTrigger>
      <MenuContent
        maxW="min(90vw, 320px)"
        maxH="min(360px, var(--available-height))"
        overflowY="auto"
      >
        {tags.length === 0 ? (
          <MenuItem value="none" disabled>
            {t("filter.noTags")}
          </MenuItem>
        ) : (
          tags.map((tag) => (
            <MenuItem
              key={tag.id}
              value={tag.id}
              onClick={() => onPick(tag.id)}
            >
              <TagDot color={tag.color} />
              <chakra.span truncate>{tag.label}</chakra.span>
            </MenuItem>
          ))
        )}
      </MenuContent>
    </MenuRoot>
  );
}
