import { useRef } from "react";
import { Box, Icon, Text, chakra } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { FiChevronDown, FiClock } from "@/design-system/foundations/icons";
import {
  MenuContent,
  MenuItemGroup,
  MenuRadioItem,
  MenuRadioItemGroup,
  MenuRoot,
  MenuSeparator,
  MenuTrigger,
} from "@/design-system/primitives/menu";
import { formatTime } from "@/shared/utils/date/date";
import {
  periods,
  type LandscapeMode,
  type Period,
} from "../hooks/useAuthLandscape";

interface Props {
  period: Period;
  mode: LandscapeMode;
  now: Date;
  setMode: (mode: LandscapeMode) => void;
}

export function LandscapeMenu({ period, mode, now, setMode }: Props) {
  const { t } = useTranslation("auth");
  const trigger = useRef<HTMLButtonElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const time = formatTime(now.toISOString());
  const periodLabel = t(`hero.${period}`);
  const label = mode === "auto" ? `${time} · ${periodLabel}` : periodLabel;
  return (
    <MenuRoot
      positioning={{ placement: "bottom-end", gutter: 8 }}
      onExitComplete={() => {
        // A closing menu can regain focus during rapid keyboard navigation.
        const active = document.activeElement;
        if (active === document.body || content.current?.contains(active)) {
          trigger.current?.focus({ preventScroll: true });
        }
      }}
    >
      <MenuTrigger asChild>
        <chakra.button
          ref={trigger}
          type="button"
          aria-label={`${t("hero.landscape")} · ${label}`}
          display="flex"
          alignItems="center"
          gap="2"
          h="36px"
          px="2.5"
          borderRadius="full"
          fontSize="md"
          fontWeight="600"
          cursor="pointer"
          _hover={{ bg: "bg.hover" }}
          _expanded={{ bg: "bg.brand.subtle" }}
          focusVisibleRing="outside"
        >
          <Icon boxSize="16px">
            <FiClock />
          </Icon>
          <chakra.span hideBelow="md" fontVariantNumeric="tabular-nums">
            {label}
          </chakra.span>
          <Icon hideBelow="md" boxSize="14px">
            <FiChevronDown />
          </Icon>
        </chakra.button>
      </MenuTrigger>
      <MenuContent ref={content} w="260px" p="1.5" borderRadius="2xl">
        <MenuItemGroup title={t("hero.landscape")}>
          <MenuRadioItemGroup
            value={mode}
            onValueChange={({ value }) => setMode(value as LandscapeMode)}
          >
            <MenuRadioItem value="auto" gap="2" py="2.5" borderRadius="lg">
              <FiClock />
              {t("hero.auto")}
              <Text as="span" fontSize="sm" color="text.secondary">
                {time}
              </Text>
            </MenuRadioItem>
            <MenuSeparator />
            {periods.map(({ id, start }, index) => {
              const end = periods[(index + 1) % periods.length].start;
              return (
                <MenuRadioItem
                  key={id}
                  value={id}
                  gap="3"
                  py="2"
                  borderRadius="lg"
                  _checked={{ bg: "bg.brand.subtle", color: "text.link" }}
                >
                  <Box
                    className="auth-swatch"
                    data-period={id}
                    aria-hidden
                    w="40px"
                    h="28px"
                    borderRadius="md"
                  />
                  {t(`hero.${id}`)}
                  <Text as="span" fontSize="xs" color="text.secondary">
                    {start}:00 – {end}:00
                  </Text>
                </MenuRadioItem>
              );
            })}
          </MenuRadioItemGroup>
        </MenuItemGroup>
      </MenuContent>
    </MenuRoot>
  );
}
