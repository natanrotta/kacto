import { useState } from "react";

import { useNavigate, useParams } from "react-router-dom";

import {
  templatePath,
  NEW_TEMPLATE,
  TEMPLATES_PATH,
} from "@/modules/custom-fields/utils/templatePath";

export function useCustomFieldTemplatePageController() {
  const { templateId = NEW_TEMPLATE } = useParams();
  const navigate = useNavigate();
  const [createdId, setCreatedId] = useState<string | null>(null);
  const created = (id: string) => {
    setCreatedId(id);
    navigate(templatePath(id), { replace: true });
  };
  const backToList = () => navigate(TEMPLATES_PATH, { replace: true });
  return { templateId, createdId, created, backToList };
}
