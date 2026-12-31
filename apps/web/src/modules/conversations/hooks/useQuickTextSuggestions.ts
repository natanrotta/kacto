import {
  useId,
  useRef,
  useState,
  useEffect,
  type KeyboardEvent,
  type RefObject,
} from "react";
import {
  PICKER_SEARCH_MAX_LENGTH,
  type QuickTextDTO,
} from "@kacto/shared-types";
import { useDebounce } from "@/shared/hooks/useDebounce";
import { useQuickTexts } from "@/modules/conversations/application/queries/useQuickTexts";

export function slashRange(text: string, caret: number) {
  const match = /(?:^|\s)\/([^\s/]*)$/u.exec(text.slice(0, caret));
  const query = match?.[1];
  if (query === undefined || query.length > PICKER_SEARCH_MAX_LENGTH)
    return null;
  return { start: caret - query.length - 1, end: caret, query };
}

export function useQuickTextSuggestions(
  field: RefObject<HTMLTextAreaElement | null>,
  text: string,
  change: (value: string) => void,
  maxLength: number,
) {
  const id = useId();
  const list = useRef<HTMLDivElement>(null);
  const [range, setRange] = useState<ReturnType<typeof slashRange>>(null);
  const [index, setIndex] = useState(0);
  const active =
    range && text.slice(range.start, range.end) === "/" + range.query
      ? range
      : null;
  const query = active?.query ?? "";
  const term = useDebounce(query, 500);
  const ready = query === "" || term === query;
  const result = useQuickTexts(query ? term : "", {
    enabled: !!active && ready,
    limit: query ? undefined : 5,
  });
  const items = ready
    ? (result.data?.pages.flatMap((page) => page.items) ?? [])
    : [];
  const selected = Math.min(index, Math.max(0, items.length - 1));
  const busy = !ready || result.isLoading;
  const track = (value: string) => {
    const el = field.current;
    const next =
      el && el.selectionStart === el.selectionEnd
        ? slashRange(value, el.selectionStart)
        : null;
    setRange(next);
    setIndex(0);
  };
  const replace = (body: string) => {
    if (!active) return;
    const value = text.slice(0, active.start) + body + text.slice(active.end);
    const caret = active.start + body.length;
    setRange(null);
    change(value);
    requestAnimationFrame(() => field.current?.setSelectionRange(caret, caret));
  };
  const fits = (item: QuickTextDTO) =>
    !!active &&
    text.length - (active.end - active.start) + item.body.length <= maxLength;
  const choose = (item: QuickTextDTO) => {
    if (!active || !fits(item)) return;
    const space =
      text.length - (active.end - active.start) + item.body.length < maxLength
        ? " "
        : "";
    replace(item.body + space);
  };
  const dismiss = () => {
    if (active?.query === "") replace("");
    else setRange(null);
  };
  const handleKey = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (!active || event.nativeEvent.isComposing || event.shiftKey)
      return false;
    const key = event.key;
    if (key === "Escape") dismiss();
    else if (key === "ArrowUp") setIndex(Math.max(0, selected - 1));
    else if (key === "ArrowDown") {
      if (
        selected === items.length - 1 &&
        query &&
        result.hasNextPage &&
        !result.isFetching
      )
        void result.fetchNextPage();
      setIndex(Math.min(selected + 1, Math.max(0, items.length - 1)));
    } else if (key === "Enter" || key === "Tab") {
      const item = items[selected];
      if (item) choose(item);
      else if (key === "Tab" || (!busy && active.query)) return false;
    } else return false;
    event.preventDefault();
    event.stopPropagation();
    return true;
  };
  useEffect(() => {
    list.current
      ?.querySelector('[aria-selected="true"]')
      ?.scrollIntoView?.({ block: "nearest" });
  }, [selected]);
  return {
    id,
    list,
    active,
    items,
    busy,
    selected,
    setIndex,
    choose,
    dismiss,
    handleKey,
    track,
    fits,
    result,
  };
}
