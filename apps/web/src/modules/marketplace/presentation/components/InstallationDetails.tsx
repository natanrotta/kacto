import { Flex, Link, Stack, Text } from "@chakra-ui/react";
import { MARKETPLACE_PART_KINDS } from "@pingo/shared-types";
import { useTranslation } from "react-i18next";
import { Link as RouterLink } from "react-router-dom";
import { useFeature } from "@/core/access/FeatureContext";
import type { MarketplaceModelDetail } from "@/modules/marketplace/domain/entities/MarketplaceModel";
import { KIND_ICONS } from "@/modules/marketplace/presentation/utils/kindIcons";
import { partPath } from "@/modules/marketplace/presentation/utils/partPath";
import { FiArrowUpRight } from "@/shared/components/icons";

type Installation = NonNullable<MarketplaceModelDetail["lastInstallation"]>;

/** The receipt is separate from the preview: omitted parts don't belong here,
 * and the plan for a new installation may already suggest different names. */
export function InstallationDetails({ items }: Installation) {
  const { t } = useTranslation("marketplace");
  const contacts = useFeature("CONTACTS");
  const types = [...new Set(items.map(({ type }) => type))];
  return (
    <Stack gap="5" data-cy="marketplace-receipt">
      {types.map((type) => {
        const Icon = KIND_ICONS[MARKETPLACE_PART_KINDS[type]];
        return (
          <Stack as="section" key={type} gap="2">
            <Flex
              as="h3"
              align="center"
              gap="2"
              fontWeight="semibold"
              fontSize="md"
            >
              <Icon aria-hidden /> {t(`sections.${type}`)}
            </Flex>
            <Stack
              as="ul"
              listStyleType="none"
              gap="0"
              borderWidth="1px"
              borderColor="border.subtle"
              borderRadius="lg"
            >
              {items
                .filter((item) => item.type === type)
                .map((item) => {
                  const path =
                    type === "tag" && !contacts ? null : partPath(item);
                  return (
                    <Flex
                      as="li"
                      key={item.id}
                      gap="3"
                      justify="space-between"
                      align="center"
                      px="4"
                      py="3"
                      fontSize="sm"
                      _notFirst={{
                        borderTopWidth: "1px",
                        borderColor: "border.subtle",
                      }}
                    >
                      {path ? (
                        <Link asChild color="text.link" overflowWrap="anywhere">
                          <RouterLink to={path}>
                            {item.label} <FiArrowUpRight aria-hidden />
                          </RouterLink>
                        </Link>
                      ) : (
                        <Text>{item.label}</Text>
                      )}
                      <Text
                        fontSize="xs"
                        color={item.isNew ? "status.success.fg" : "text.muted"}
                      >
                        {t(item.isNew ? "part.created" : "part.exists", {
                          context: type,
                        })}
                      </Text>
                    </Flex>
                  );
                })}
            </Stack>
          </Stack>
        );
      })}
    </Stack>
  );
}
