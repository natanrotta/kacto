import { useState } from "react";
import { useEmailTemplatesQuery } from "../application/queries/useEmailTemplates";
export function useEmailTemplateOptions() {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const query = useEmailTemplatesQuery(search, { enabled: open });
  return { open, setOpen, search, setSearch, query, shown: query.data ?? [] };
}
