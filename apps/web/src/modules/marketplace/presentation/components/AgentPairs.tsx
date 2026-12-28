import { Flex, Link, Stack, Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { Link as RouterLink } from "react-router-dom";
import { useMarketplaceModels } from "@/modules/marketplace/application/query/useMarketplace";
import { modelPath } from "@/modules/marketplace/presentation/utils/modelPath";

/** The models an agent goes with, but the ones the user cannot create. */
export function AgentPairs({ pairs }: { pairs: string[] }) {
  const { t } = useTranslation("marketplace");
  const { data = [] } = useMarketplaceModels();
  const models = data.filter(({ key }) => pairs.includes(key));
  if (models.length === 0) return null;
  return (
    <Stack gap="1">
      <Text textStyle="caption" fontWeight="600" color="text.primary">
        {t("agents.pairs")}
      </Text>
      <Flex as="ul" listStyleType="none" gap="1" columnGap="4" wrap="wrap">
        {models.map((model) => (
          <li key={model.key}>
            <Link asChild fontSize="sm" color="text.link">
              <RouterLink to={modelPath(model)}>
                {t("agents.pair", {
                  kind: t(`kinds.${model.kind}`),
                  name: model.name,
                })}
              </RouterLink>
            </Link>
          </li>
        ))}
      </Flex>
    </Stack>
  );
}
