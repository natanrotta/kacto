import { type PropsWithChildren } from "react";

import { ChatSendsContext } from "@/modules/conversations/context/chatSendsContextValue";

import { useChatSendsProviderController } from "@/modules/conversations/hooks/useChatSendsProviderController";

/**
 * What is written in the inbox's conversations, until each chat has it. It
 * lives above the open conversation, so a send on its way, or one that
 * failed, is still there (with its retry) when the user comes back to its
 * chat. Context, not server data: these are rows the API may never have.
 *
 * Each chat sends one at a time, in the order written, each with its row key
 * as its idempotency key. While a request runs, the chat's newest page is
 * held (no longer than `HOLD_MAX_MS`), and the next send waits for the read
 * that ends the hold. A request with no answer in `SEND_CEILING_MS` is
 * `unknown` and the queue goes on; a late answer still settles it.
 *
 * The row says why a send failed: there is no toast. A send that Meta refused
 * or did not answer is a message of the chat already, failed (the API stores
 * every send it takes): its row becomes that message, which says why and
 * offers to send it again.
 */
export function ChatSendsProvider(props: PropsWithChildren) {
  const { children, value } = useChatSendsProviderController(props);

  return (
    <ChatSendsContext.Provider value={value}>
      {children}
    </ChatSendsContext.Provider>
  );
}
