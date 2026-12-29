import { Box, Icon, Text, chakra } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { FiGlobe } from "@/design-system/foundations/icons";
import { LanguageFlag } from "@/design-system/media/LanguageFlag";
import {
  MenuContent,
  MenuItemGroup,
  MenuRadioItem,
  MenuRadioItemGroup,
  MenuRoot,
  MenuTrigger,
} from "@/design-system/primitives/menu";

interface LanguageSelectorProps {
  language: string;
  languages: readonly { label: string; value: string; code: string }[];
  changeLanguage: (language: string) => Promise<void>;
}

export function LanguageSelector({
  language,
  languages,
  changeLanguage,
}: LanguageSelectorProps) {
  const { t } = useTranslation("common");
  const active =
    languages.find(({ value }) => value === language) ?? languages[0];
  const shortLabel = active?.label.split(" (")[0];
  return (
    <MenuRoot positioning={{ placement: "bottom-end", gutter: 8 }}>
      <MenuTrigger asChild>
        <chakra.button
          type="button"
          data-cy="language-menu"
          aria-label={`${t("layout.language")} · ${shortLabel}`}
          display="flex"
          alignItems="center"
          gap="2"
          h="36px"
          px="2.5"
          borderRadius="lg"
          color="text.primary"
          fontSize="md"
          fontWeight="600"
          cursor="pointer"
          _hover={{ bg: "bg.surface" }}
          _expanded={{ bg: "bg.brand.subtle" }}
          focusVisibleRing="outside"
        >
          <Icon boxSize="16px">
            <FiGlobe />
          </Icon>
          <chakra.span hideBelow="sm">{shortLabel}</chakra.span>
        </chakra.button>
      </MenuTrigger>
      <MenuContent w="256px" p="1.5" borderRadius="2xl">
        <MenuItemGroup title={t("layout.language").toLocaleUpperCase(language)}>
          <MenuRadioItemGroup
            value={language}
            onValueChange={({ value }) => void changeLanguage(value)}
          >
            {languages.map((option) => (
              <MenuRadioItem
                key={option.value}
                value={option.value}
                data-cy={`language-option-${option.value}`}
                gap="3"
                px="3"
                py="2"
                h="54px"
                borderRadius="lg"
                cursor="pointer"
                _checked={{
                  bg: "bg.brand.subtle",
                  color: "text.link",
                  "& svg": { color: "text.link" },
                }}
              >
                <LanguageFlag language={option.value} />
                <Box>
                  <Text fontWeight="500" fontSize="md" lineHeight="20px">
                    {option.label}
                  </Text>
                  <Text color="text.muted" fontSize="xs" lineHeight="16px">
                    {option.code}
                  </Text>
                </Box>
              </MenuRadioItem>
            ))}
          </MenuRadioItemGroup>
        </MenuItemGroup>
      </MenuContent>
    </MenuRoot>
  );
}
