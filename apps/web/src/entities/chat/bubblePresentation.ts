import type { StoredInteractive } from "@pingo/shared-types";

import { FiFileText } from "@/design-system/foundations/icons";

import { type BubbleAction } from "@/entities/chat/BubbleActions";

import {
  type BubbleKind,
  type BubbleMessage,
} from "@/entities/chat/bubbleKind";
export const CARD_KINDS = new Set<BubbleKind>([
  "comment",
  "mention",
  "share",
  "story_reply",
  "story_mention",
]);

export function badgeOf(
  kind: BubbleKind,
): { icon: typeof FiFileText; label: string } | null {
  if (kind === "template") return { icon: FiFileText, label: "chat.template" };
  return null;
}

/** The buttons offered under the bubble, from the template or the interactive. */
export function actionsOf(
  kind: BubbleKind,
  content: NonNullable<BubbleMessage["content"]>,
): {
  actions: BubbleAction[];
  list?: StoredInteractive["list"];
} | null {
  if (kind === "template" && content.template?.buttons?.length) {
    return { actions: content.template.buttons.map((title) => ({ title })) };
  }
  if (kind === "list" && content.interactive?.list) {
    return { actions: [], list: content.interactive.list };
  }
  if (
    (kind === "buttons" || kind === "cta_url") &&
    content.interactive?.buttons?.length
  ) {
    return {
      actions: content.interactive.buttons.map(({ title, url }) => ({
        title,
        url,
      })),
    };
  }
  return null;
}
