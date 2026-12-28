import { Flex } from "@chakra-ui/react";
import {
  MARKETPLACE_AREAS,
  MARKETPLACE_EMAIL_INTENTS,
  type MarketplaceKind,
} from "@pingo/shared-types";
import { useTranslation } from "react-i18next";
import { EMAIL_SHAPES } from "@/modules/marketplace/presentation/utils/emailShape";
import type { ModelFilters } from "@/modules/marketplace/presentation/utils/filterModels";
import {
  FiFilter,
  FiLayers,
  FiMail,
  FiShapes,
} from "@/shared/components/icons";
import { FilterMenu } from "@/shared/components/ui/FilterMenu";

interface ModuleOption {
  value: "all" | MarketplaceKind;
  label: string;
  count: number;
}

interface CatalogFiltersProps {
  modules: ModuleOption[];
  selected: ModuleOption["value"];
  onSelect: (value: string) => void;
  compact: boolean;
  email: boolean;
  filters: ModelFilters;
  onChange: (change: Partial<ModelFilters>) => void;
}

export function CatalogFilters({
  compact,
  email,
  filters,
  onChange,
  modules,
  selected,
  onSelect,
}: CatalogFiltersProps) {
  const { t } = useTranslation("marketplace");
  return (
    <Flex align="center" gap="2" wrap="wrap">
      {compact && (
        <FilterMenu
          label={t("page.kinds")}
          icon={FiLayers}
          allValue="all"
          value={selected}
          options={modules}
          onChange={onSelect}
          dataCy="marketplace-module"
        />
      )}
      <FilterMenu
        label={t("areas.all")}
        icon={FiShapes}
        value={filters.area}
        allValue="all"
        options={(["all", ...MARKETPLACE_AREAS] as const).map((value) => ({
          value,
          label: t(`areas.${value}`),
        }))}
        onChange={(area) => onChange({ area })}
        dataCy="marketplace-area"
      />
      {email && (
        <>
          <FilterMenu
            label={t("emails.format")}
            icon={FiMail}
            value={filters.shape}
            allValue="all"
            options={(["all", ...EMAIL_SHAPES] as const).map((value) => ({
              value,
              label: t(`emails.shapes.${value}`),
            }))}
            onChange={(shape) => onChange({ shape })}
            dataCy="marketplace-email-shape"
          />
          <FilterMenu
            label={t("emails.intent")}
            icon={FiFilter}
            value={filters.intent}
            allValue="all"
            options={(["all", ...MARKETPLACE_EMAIL_INTENTS] as const).map(
              (value) => ({
                value,
                label: t(`emails.intents.${value}`),
              }),
            )}
            onChange={(intent) => onChange({ intent })}
            dataCy="marketplace-email-intent"
          />
        </>
      )}
    </Flex>
  );
}
