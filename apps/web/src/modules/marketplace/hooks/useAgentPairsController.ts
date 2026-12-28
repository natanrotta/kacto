import { useTranslation } from "react-i18next";

import { useMarketplaceModelsQuery } from "@/modules/marketplace/application/queries/useMarketplace";

export function useAgentPairsController({ pairs }: { pairs: string[] }) {
  const { t } = useTranslation("marketplace");
  const { data = [] } = useMarketplaceModelsQuery();
  const models = data.filter(({ key }) => pairs.includes(key));
  return { t, models };
}
