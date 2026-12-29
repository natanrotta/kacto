import { useGuideNavigation } from "@/modules/development/hooks/useGuideNavigation";
import { Box, Flex, VisuallyHidden } from "@chakra-ui/react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import {
  DrawerCloseTrigger,
  DrawerContent,
  DrawerRoot,
  DrawerTitle,
} from "@/design-system/primitives/drawer";
import { PAGE_GUTTER_TOP, PAGE_GUTTER_X } from "@/shared/constants/layout";
import { groups } from "@/modules/development/catalog/entry";
import { firstPage, pages, catalog } from "@/modules/development/hooks/useCatalog";
import { Button, Stack } from "@chakra-ui/react";
import { FiGrid } from "@/design-system/foundations/icons";
import { PageHeader } from "@/design-system/layout/PageHeader";
import { StyleguideSection } from "@/modules/development/components/styleguide/StyleguideSection";
import { useGuideText } from "@/modules/development/hooks/useGuideText";
import { ComponentDoc } from "@/modules/development/components/styleguide/ComponentDoc";
import { CatalogNav } from "@/modules/development/components/styleguide/CatalogNav";
import { StyleguideTopbar } from "@/modules/development/components/styleguide/StyleguideTopbar";

export function StyleguidePage() {
  const pathname = useLocation().pathname.replace(/\/+$/, "");
  const t = useGuideText();
  const { desktop, open, setOpen, input, main, onSelect } =
    useGuideNavigation(pathname);
  const index = pages.findIndex((page) => page.to === pathname);
  const entry = pages[index];
  if (!entry) return <Navigate to={firstPage} replace />;
  const sidebar = (
    <CatalogNav inputRef={input} active={pathname} onSelect={onSelect} />
  );
  return (
    <Flex h="100dvh" bg="bg.surface" color="text.primary">
      {desktop ? (
        <Box
          w="17rem"
          flexShrink={0}
          borderRightWidth="1px"
          borderColor="border.default"
        >
          {sidebar}
        </Box>
      ) : (
        <DrawerRoot
          placement="start"
          open={open}
          onOpenChange={(details) => setOpen(details.open)}
          initialFocusEl={() => input.current}
          lazyMount
          unmountOnExit
        >
          <DrawerContent maxW="min(21rem, 90vw)">
            <VisuallyHidden>
              <DrawerTitle>{t("library")}</DrawerTitle>
            </VisuallyHidden>
            <DrawerCloseTrigger />
            {sidebar}
          </DrawerContent>
        </DrawerRoot>
      )}
      <Flex flex={1} minW={0} direction="column">
        <StyleguideTopbar
          index={index}
          group={groups[entry.group]}
          onMenu={() => setOpen(true)}
        />
        <Box
          as="main"
          aria-label="Documentação do componente"
          ref={main}
          tabIndex={-1}
          outline="none"
          flex={1}
          overflowY="auto"
          px={PAGE_GUTTER_X}
          py={PAGE_GUTTER_TOP}
        >
          <ComponentDoc key={pathname} entry={entry} />
        </Box>
      </Flex>
    </Flex>
  );
}

export function StyleguideGallery() {
  const navigate = useNavigate();
  return (
    <Stack gap={6} pb={10}>
      <Box>
        <PageHeader
          icon={FiGrid}
          title="Styleguide"
          description="Componentes e fundamentos do Kacto CRM."
          actions={
            <Button size="sm" onClick={() => navigate(firstPage)}>
              Explorar catálogo
            </Button>
          }
        />
      </Box>
      {catalog.map((entry) => (
        <StyleguideSection
          key={entry.id}
          id={entry.id === "table" ? "components" : entry.id}
          title={entry.title}
          to={entry.to}
        >
          <entry.Preview />
        </StyleguideSection>
      ))}
    </Stack>
  );
}
