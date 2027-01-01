export const queryKeys = {
  siteLeads: {
    all: ["site-leads"] as const,
    list: (page: number, search: string) =>
      ["site-leads", "list", page, search] as const,
  },
};
