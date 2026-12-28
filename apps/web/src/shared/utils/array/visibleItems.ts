export function visibleItems<T>(items: readonly T[], limit: number) {
  const shown = items.slice(0, Math.max(0, limit));
  return { shown, hidden: items.length - shown.length };
}
