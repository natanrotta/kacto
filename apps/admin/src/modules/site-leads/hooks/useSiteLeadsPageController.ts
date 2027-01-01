import { useEffect, useState } from "react";
import { useSiteLeads } from "@/modules/site-leads/application/queries/useSiteLeads";

const SEARCH_DELAY_MS = 300;

export function useSiteLeadsPageController() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [term, setTerm] = useState("");

  // The request waits for the typing to pause.
  useEffect(() => {
    const next = search.trim();
    if (next === term) return;
    // A new search starts on its first page, in the same request.
    const timer = window.setTimeout(() => {
      setTerm(next);
      setPage(1);
    }, SEARCH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [search, term]);

  const leads = useSiteLeads(page, term);
  return {
    leads,
    page,
    setPage,
    search,
    changeSearch: setSearch,
    term,
    /** What is on screen answers another page or another search. */
    stale: leads.isPlaceholderData || term !== search.trim(),
  };
}
