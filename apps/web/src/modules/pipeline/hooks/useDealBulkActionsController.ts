import { useState } from "react";

import { useTranslation } from "react-i18next";
import { type BulkDealActionDTO } from "@kacto/shared-types";

import { useTagOptions } from "@/core/access/FeatureContext";
import { type TagWithCount } from "@/modules/contacts";
import { useBulkDealsMutation } from "@/modules/pipeline/application/mutations/usePipelineDealsMutations";
import type {
  PipelineDetail,
  LostReason,
} from "@/modules/pipeline/domain/entities/Pipeline";

export interface Props {
  detail: PipelineDetail;
  tags: TagWithCount[];
  ids: ReadonlySet<string>;
  onDone: (ids: string[]) => void;
  onClear: () => void;
}
export function useDealBulkActionsController({
  detail,
  tags,
  ids,
  onDone,
  onClear,
}: Props) {
  const { t } = useTranslation("pipeline");
  const canTag = useTagOptions();
  const bulk = useBulkDealsMutation(detail.pipeline.id);
  const [pending, ask] = useState<BulkDealActionDTO | null>(null);
  const [reason, setReason] = useState<LostReason | null>(null);
  const close = () => {
    ask(null);
    setReason(null);
  };
  const run = (input: BulkDealActionDTO) => {
    bulk.mutate(
      { input, ids: [...ids] },
      {
        onSuccess: (_, submitted) => {
          onDone(submitted.ids);
          close();
        },
      },
    );
  };
  const busy = bulk.isPending;
  const count = ids.size;

  return {
    detail,
    tags,
    ids,
    onDone,
    onClear,
    t,
    canTag,
    pending,
    ask,
    reason,
    setReason,
    close,
    run,
    busy,
    count,
  };
}
