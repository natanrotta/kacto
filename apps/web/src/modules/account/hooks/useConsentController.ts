import { useCallback, useMemo, useState } from "react";

import { useTranslation } from "react-i18next";

import type { OAuthConsentPreview } from "@/modules/account/domain/entities/OAuth";
import { useDecideOAuthConsentMutation } from "@/modules/account/application/mutations/useOAuthMutations";
import {
  isSafeRedirect,
  readAuthorizationParams,
} from "@/modules/account/utils/oauthRequest";

const leave = (url: string): void => window.location.assign(url);

export interface ConsentProps {
  preview: OAuthConsentPreview;
  params: ReturnType<typeof readAuthorizationParams>;
}
export function useConsentController({ preview, params }: ConsentProps) {
  const { t } = useTranslation(["settings", "common"]);
  const decide = useDecideOAuthConsentMutation();
  const { client, agents, requestedAgentKey, lockedAgentId } = preview;
  // The URL of one agent can only be that agent; with no agent of that key
  // there is nothing to approve.
  const isLocked = requestedAgentKey !== null;
  const choices = useMemo(
    () => (isLocked ? agents.filter(({ id }) => id === lockedAgentId) : agents),
    [agents, isLocked, lockedAgentId],
  );
  const [picked, setPicked] = useState<string | null>(null);
  const [leftTo, setLeftTo] = useState<"approve" | "deny" | null>(null);
  const [badRedirect, setBadRedirect] = useState(false);

  const only = choices.length === 1 ? choices[0] : undefined;
  const chosen =
    choices.find(({ id }) => id === (isLocked ? lockedAgentId : picked)) ??
    (only?.active ? only : undefined);
  const canApprove = chosen?.active === true;

  const send = useCallback(
    (decision: "approve" | "deny") => {
      setLeftTo(decision);
      decide.mutate(
        {
          params,
          decision,
          ...(decision === "approve" && chosen ? { agentId: chosen.id } : {}),
        },
        {
          onSuccess: ({ redirectUrl }) => {
            if (isSafeRedirect(redirectUrl)) leave(redirectUrl);
            else setBadRedirect(true);
          },
          onError: () => setLeftTo(null),
        },
      );
    },
    [chosen, decide, params],
  );

  // After the answer the browser is leaving: the buttons stay busy.
  const isBusy = leftTo !== null && !badRedirect;
  return {
    t,
    client,
    requestedAgentKey,
    lockedAgentId,
    isLocked,
    choices,
    setPicked,
    leftTo,
    badRedirect,
    chosen,
    canApprove,
    send,
    isBusy,
  };
}
