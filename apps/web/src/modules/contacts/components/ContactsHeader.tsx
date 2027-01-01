import { Box, Button, Icon } from "@chakra-ui/react";

import {
  FiPlus,
  FiTag,
  FiUploadCloud,
  FiUsers,
} from "@/design-system/foundations/icons";
import { openContactImportModal } from "@/modules/contacts/hooks/useContactImportModal";

import { FilterBar } from "@/design-system/navigation/FilterBar";

import { PageHeader } from "@/design-system/layout/PageHeader";

import type { ContactsView } from "../hooks/useContactsPageController";
export function ContactsHeader({
  t,
  canManageTags,
  canImport,
  filters,
  searchInput,
  isManagingTags,
  setManagingTags,
  openNew,
}: Pick<
  ContactsView,
  | "t"
  | "canManageTags"
  | "canImport"
  | "filters"
  | "searchInput"
  | "isManagingTags"
  | "setManagingTags"
  | "openNew"
>) {
  return (
    <>
      <PageHeader
        icon={FiUsers}
        title={t("title")}
        description={t("description")}
        actions={
          <>
            <Box w={{ base: "full", md: "260px" }} role="search">
              <FilterBar
                inputRef={searchInput}
                size="sm"
                searchValue={filters.search}
                onSearchChange={filters.setSearch}
                searchPlaceholder={t("searchPlaceholder")}
                searchLabel={t("searchLabel")}
              />
            </Box>
            {canManageTags && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setManagingTags(true)}
                aria-expanded={isManagingTags}
                data-cy="contacts-open-tags"
              >
                <Icon boxSize={3.5} aria-hidden>
                  <FiTag />
                </Icon>
                {t("tags.open")}
              </Button>
            )}
            {canImport && (
              <Button
                variant="outline"
                size="sm"
                onClick={openContactImportModal}
                data-cy="contacts-import"
              >
                <Icon boxSize={3.5} aria-hidden>
                  <FiUploadCloud />
                </Icon>
                {t("importButton")}
              </Button>
            )}
            <Button size="sm" onClick={openNew} data-cy="contacts-new">
              <Icon boxSize={3.5} aria-hidden>
                <FiPlus />
              </Icon>
              {t("newContact")}
            </Button>
          </>
        }
      />
    </>
  );
}
