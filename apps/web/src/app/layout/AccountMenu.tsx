import { useAccountBrand } from "./useAccountBrand";
import { BrandHeader } from "@/entities/branding/BrandHeader";
import { useId, useState } from "react";
import { flushSync } from "react-dom";
import { Box, chakra, Flex, Icon, Text } from "@chakra-ui/react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  MenuContent,
  MenuItem,
  MenuItemGroup,
  MenuRadioItem,
  MenuRadioItemGroup,
  MenuRoot,
  MenuSeparator,
  MenuTrigger,
} from "@/design-system/primitives/menu";
import { useColorMode } from "@/design-system/primitives/color-mode";
import { Tooltip } from "@/design-system/primitives/tooltip";
import { FiLogOut, FiMoon, FiSettings, FiSun } from "@/design-system/foundations/icons";
import { AppVersion } from "@/app/layout/AppVersion";
import { UserAvatar } from "@/design-system/media/UserAvatar";
import { useAuth, useChangeLanguage, useSelectAccount } from "@/modules/auth";
import { requestLeave } from "@/shared/hooks/useUnsavedChangesGuard";
import { originOf, playScreenTransition } from "@/design-system/motion";
import { LanguageFlag } from "@/app/layout/LanguageFlag";
import { ROUTE_PATHS } from "@/app/router/RoutePaths";

interface AccountMenuProps {
  /** `right-end` beside the rail, `top-end` above the bottom navigation. */
  placement: "right-end" | "top-end";
}

/** The account button on the backdrop, and its menu: settings, the theme,
 *  the language, sign-out and the build version. Nothing without a user. */
export function AccountMenu({ placement }: AccountMenuProps) {
  const { t } = useTranslation("common");
  const brand = useAccountBrand();
  const { user, signOut, isSubmitting } = useAuth();
  const { language, languages, changeLanguage } = useChangeLanguage();
  const { colorMode, toggleColorMode } = useColorMode();
  const selectAccount = useSelectAccount();
  const navigate = useNavigate();
  const isDark = colorMode === "dark";
  const isRail = placement === "right-end";
  // Both overlays use the same button for positioning and focus.
  const triggerId = useId();
  const [menuOpen, setMenuOpen] = useState(false);

  if (!user) return null;

  return (
    <MenuRoot
      ids={{ trigger: triggerId }}
      positioning={{ placement, gutter: 12 }}
      onOpenChange={({ open }) => setMenuOpen(open)}
    >
      <Tooltip
        ids={{ trigger: triggerId }}
        disabled={!isRail}
        open={menuOpen ? false : undefined}
        content={t("layout.accountMenu")}
        positioning={{ placement: "right" }}
        openDelay={200}
      >
        <MenuTrigger asChild>
          <chakra.button
            type="button"
            data-cy="user-menu-trigger"
            aria-label={t("layout.account")}
            position="relative"
            display="inline-flex"
            boxSize={9}
            p="2px"
            borderRadius="full"
            cursor="pointer"
            boxShadow="inset 0 0 0 2px {colors.border.rail-strong}"
            transition="box-shadow 0.2s ease"
            _hover={{
              boxShadow: "inset 0 0 0 2px {colors.border.rail-active}",
            }}
            _expanded={{
              boxShadow: "inset 0 0 0 2px {colors.border.rail-active}",
            }}
            _focusVisible={{
              outline: "2px solid",
              outlineColor: "border.focus",
              outlineOffset: "2px",
            }}
          >
            <UserAvatar avatarRef={user.avatarRef} size={32} />
            {isRail && (
              <Flex
                as="span"
                aria-hidden
                position="absolute"
                bottom="-1"
                right="-1"
                boxSize="5"
                align="center"
                justify="center"
                borderRadius="full"
                bg="bg.surface"
                color="text.brand"
                borderWidth="1px"
                borderColor="border.subtle"
                shadow="sm"
                pointerEvents="none"
              >
                <Icon boxSize="3.5">
                  <FiSettings />
                </Icon>
              </Flex>
            )}
          </chakra.button>
        </MenuTrigger>
      </Tooltip>
      <MenuContent w="248px" data-cy="user-menu">
        <Box mx="-1" mt="-1" mb="1" borderTopRadius="xl" overflow="hidden">
          <BrandHeader {...brand} />
        </Box>
        <Flex align="center" gap="2.5" px="2.5" pt="2" pb="2.5">
          <UserAvatar avatarRef={user.avatarRef} size={30} />
          <Box minW={0}>
            <Text fontSize="sm" fontWeight="600" color="text.primary" truncate>
              {user.name}
            </Text>
            <Text fontSize="xs" color="text.muted" truncate>
              {user.email}
            </Text>
          </Box>
        </Flex>
        <MenuSeparator />
        {user.accounts?.map((account) => (
          <MenuItem
            key={account.id}
            value={account.id}
            disabled={account.id === user.active?.id}
            onClick={() => {
              requestLeave(() => void selectAccount(account.id));
            }}
          >
            {account.name}
          </MenuItem>
        ))}
        <MenuItem
          value="settings"
          data-cy="user-menu-settings"
          onClick={() => {
            requestLeave(() => navigate(ROUTE_PATHS.settings));
          }}
        >
          <Icon boxSize="15px" aria-hidden>
            <FiSettings />
          </Icon>
          {t("nav.settings")}
        </MenuItem>
        <MenuItem
          value="color-mode"
          onClick={(event) =>
            // The new theme spreads from the item, like ink.
            void playScreenTransition(
              "ink",
              () => flushSync(toggleColorMode),
              originOf(event.currentTarget),
            )
          }
        >
          <Icon boxSize="15px" aria-hidden>
            {isDark ? <FiSun /> : <FiMoon />}
          </Icon>
          {isDark ? t("theme.switchToLight") : t("theme.switchToDark")}
        </MenuItem>
        <MenuSeparator />
        <MenuItemGroup title={t("layout.language")}>
          <MenuRadioItemGroup
            value={language}
            onValueChange={({ value }) => void changeLanguage(value)}
          >
            {languages.map((option) => (
              <MenuRadioItem
                key={option.value}
                value={option.value}
                data-cy={`user-menu-language-${option.value}`}
                gap="2.5"
              >
                <LanguageFlag language={option.value} />
                {option.label}
              </MenuRadioItem>
            ))}
          </MenuRadioItemGroup>
        </MenuItemGroup>
        <MenuSeparator />
        <MenuItem
          value="sign-out"
          data-cy="user-menu-sign-out"
          color="status.error.fg"
          onClick={() => {
            requestLeave(() => void signOut());
          }}
          disabled={isSubmitting}
        >
          <Icon boxSize="15px" color="status.error.fg" aria-hidden>
            <FiLogOut />
          </Icon>
          {t("actions.signOut")}
        </MenuItem>
        {/* Not an item: the version is read, never chosen, and stays out of
            the name of "Sair". */}
        <Box px="2.5" pt="1" pb="1.5">
          <AppVersion />
        </Box>
      </MenuContent>
    </MenuRoot>
  );
}
