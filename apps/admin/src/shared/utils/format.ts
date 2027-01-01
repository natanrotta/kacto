const dateTime = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
});

/** An ISO instant as "31/12/2026, 14:05". */
export const formatDateTime = (iso: string): string =>
  dateTime.format(new Date(iso));
