import { DelayedSkeleton } from "@/design-system/feedback/DelayedSkeleton";
import { useLoadingPhase } from "@/design-system/motion";
import { RetryNotice } from "@/design-system/feedback/RetryNotice";

import { Heading } from "@chakra-ui/react";

import { Navigate } from "react-router-dom";
import { ROUTE_PATHS } from "@/app/router/RoutePaths";

import { TemplateEditor } from "@/modules/custom-fields/components/TemplateEditor";
import { useCanManageTemplates } from "@/modules/custom-fields/hooks/useCanManageTemplates";
import { NEW_TEMPLATE } from "@/modules/custom-fields/utils/templatePath";
import { DetailPageSkeleton } from "@/design-system/feedback/DetailPageSkeleton";
import { useCustomFieldTemplatePageController } from "@/modules/custom-fields/hooks/useCustomFieldTemplatePageController";
import { useSavedTemplateController } from "@/modules/custom-fields/hooks/useSavedTemplateController";

/** Configurações › Campos personalizados › a template, new or saved. */
export function CustomFieldTemplatePage() {
  const { templateId, createdId, created, backToList } =
    useCustomFieldTemplatePageController();

  if (!useCanManageTemplates())
    return <Navigate to={ROUTE_PATHS.settings} replace />;
  return templateId === NEW_TEMPLATE || templateId === createdId ? (
    <TemplateEditor template={null} onSaved={backToList} onCreated={created} />
  ) : (
    <SavedTemplate key={templateId} id={templateId} onSaved={backToList} />
  );
}

function SavedTemplate(props: { id: string; onSaved: () => void }) {
  const { onSaved, t, query, read } = useSavedTemplateController(props);
  const phase = useLoadingPhase(!read && !query.isError, "custom-fields");

  if (phase !== "ready")
    return (
      <DelayedSkeleton phase={phase}>
        <DetailPageSkeleton variant="two-column" />
      </DelayedSkeleton>
    );
  if (read) return <TemplateEditor template={read} onSaved={onSaved} />;
  return (
    <>
      <Heading as="h2" id="settings-section-title" size="lg" mb="4">
        {t("title")}
      </Heading>
      <RetryNotice
        title={t("loadError.title")}
        description={t("loadError.description")}
        retryLabel={t("loadError.retry")}
        onRetry={() => void query.refetch()}
      />
    </>
  );
}
