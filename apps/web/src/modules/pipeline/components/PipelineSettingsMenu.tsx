import { CardFieldsModal } from "./CardFieldsModal";
import type { Pipeline } from "../domain/entities/Pipeline";
import { memo, useRef, useState } from "react";
import { Flex, Icon, IconButton, Stack, Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import {
  MenuContent,
  MenuItem,
  MenuItemGroup,
  MenuRoot,
  MenuTrigger,
} from "@/design-system/primitives/menu";
import {
  FiColumns,
  FiLayoutTemplate,
  FiSettings,
  FiWebhook,
  type IconType,
} from "@/design-system/foundations/icons";

interface PipelineSettingsMenuProps {
  pipeline?: Pipeline;
  onEditStages: () => void;
  onOpenWebhooks: () => void;
}

/** Settings shared by the users of this pipeline. */
export const PipelineSettingsMenu = memo(function PipelineSettingsMenu({
  pipeline,
  onEditStages,
  onOpenWebhooks,
}: PipelineSettingsMenuProps) {
  const { t } = useTranslation("pipeline");
  const [editing, setEditing] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <>
      <MenuRoot positioning={{ placement: "bottom-end" }}>
        <MenuTrigger asChild>
          <IconButton
            ref={trigger}
            aria-label={t("settings.label")}
            variant="outline"
            size="sm"
            h="9"
            w="9"
            borderRadius="lg"
            bg="bg.surface"
            data-cy="pipeline-settings"
          >
            <FiSettings />
          </IconButton>
        </MenuTrigger>
        <MenuContent w="280px">
          <MenuItemGroup title={t("settings.title")}>
            <SettingsItem
              value="stages"
              icon={FiColumns}
              title={t("settings.stages")}
              hint={t("settings.stagesHint")}
              onSelect={onEditStages}
              dataCy="pipeline-settings-stages"
            />
            {pipeline && (
              <SettingsItem
                value="cards"
                icon={FiLayoutTemplate}
                title={t("settings.cards")}
                hint={t("settings.cardsHint")}
                onSelect={() => setEditing(true)}
                dataCy="pipeline-settings-cards"
              />
            )}
            <SettingsItem
              value="webhooks"
              icon={FiWebhook}
              title={t("settings.webhooks")}
              hint={t("settings.webhooksHint")}
              onSelect={onOpenWebhooks}
              dataCy="pipeline-settings-webhooks"
            />
          </MenuItemGroup>
        </MenuContent>
      </MenuRoot>
      {editing && pipeline && (
        <CardFieldsModal
          key={pipeline.id}
          pipeline={pipeline}
          finalFocusEl={() => trigger.current}
          onClose={() => setEditing(false)}
        />
      )}
    </>
  );
});

interface SettingsItemProps {
  value: string;
  icon: IconType;
  title: string;
  hint: string;
  onSelect: () => void;
  dataCy: string;
}

function SettingsItem({
  value,
  icon: ItemIcon,
  title,
  hint,
  onSelect,
  dataCy,
}: SettingsItemProps) {
  return (
    <MenuItem value={value} onClick={onSelect} gap="3" py="2" data-cy={dataCy}>
      <Flex
        aria-hidden
        align="center"
        justify="center"
        boxSize="8"
        flexShrink={0}
        borderRadius="lg"
        borderWidth="1px"
        borderColor="border.subtle"
        bg="bg.muted"
        color="text.secondary"
      >
        <Icon boxSize="4">
          <ItemIcon />
        </Icon>
      </Flex>
      <Stack gap="0" minW={0}>
        <Text fontSize="sm" fontWeight="medium" color="text.primary" truncate>
          {title}
        </Text>
        <Text fontSize="xs" color="text.muted" truncate>
          {hint}
        </Text>
      </Stack>
    </MenuItem>
  );
}
