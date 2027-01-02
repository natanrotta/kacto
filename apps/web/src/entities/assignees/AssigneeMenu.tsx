import { useOptionSearch } from "@/design-system/forms/useOptionSearch";
import { OptionSearch } from "@/design-system/forms/OptionSearch";
import { memo, useMemo } from "react";
import { Button, chakra, Icon } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import type {
  AgentRefDTO,
  AssigneeDTO,
  SetAssigneeRequestDTO,
} from "@kacto/shared-types";
import {
  MenuContent,
  MenuRadioItem,
  MenuRadioItemGroup,
  MenuRoot,
  MenuSeparator,
  MenuTrigger,
} from "@/design-system/primitives/menu";
import { FiChevronDown } from "@/design-system/foundations/icons";
import { AssigneeAvatar } from "./AssigneeAvatar";

/** What is asked: the user of the session, an agent, or nobody (`null`). */
export type AssigneeTarget = SetAssigneeRequestDTO["assignee"];

interface AssigneeMenuProps {
  /** Who it is with now; `null` is nobody. */
  value: AssigneeDTO | null;
  /** The agents offered (the active ones). */
  agents: readonly AgentRefDTO[];
  /** The illustration of the session's user, which "you" shows: in the list
   *  and, being the newest, over the one `value` carries. */
  sessionUserId: string | null;
  userAvatarRef?: string | null;
  /** Only told a choice other than the current one. */
  onChange: (target: AssigneeTarget) => void;
  /** A change is being saved. */
  onOpenChange?: (open: boolean) => void;
  isBusy?: boolean;
  /** `compact` sits in a header; `field` fills its column, like a select. */
  variant?: "compact" | "field";
  /** `false` inside a modal: the list renders in the dialog, not over it. */
  portalled?: boolean;
  dataCy?: string;
}

const USER = "user";
const NONE = "none";
const agentKey = (id: string) => `agent:${id}`;

const keyOf = (
  assignee: AssigneeDTO | null,
  sessionUserId: string | null,
): string =>
  assignee === null
    ? NONE
    : assignee.type === "user"
      ? assignee.id === sessionUserId
        ? USER
        : `user:${assignee.id}`
      : agentKey(assignee.id);

const ITEM = {
  minH: "10",
  px: "2.5",
  gap: "2.5",
  borderRadius: "lg",
  fontSize: "sm",
} as const;

/**
 * Who a chat or a deal is with, and the menu that hands it over: to the user
 * of the session, to one of the agents, or to nobody.
 */
export const AssigneeMenu = memo(function AssigneeMenu({
  value,
  agents,
  userAvatarRef,
  sessionUserId,
  onChange,
  onOpenChange,
  isBusy = false,
  variant = "compact",
  portalled = true,
  dataCy = "assignee-menu",
}: AssigneeMenuProps) {
  const { t } = useTranslation("common");
  const current = keyOf(value, sessionUserId);
  const isSelf = value?.type === "user" && value.id === sessionUserId;
  // The agent it is with stays in the list even when it is no longer offered.
  const offered = useMemo(
    () =>
      value?.type === "agent" && !agents.some(({ id }) => id === value.id)
        ? [...agents, value]
        : agents,
    [agents, value],
  );
  const search = useOptionSearch();
  const visible = offered.filter((a) => search.matches(a.name));
  const you = search.matches(t("assignee.you"));
  const none = search.matches(t("assignee.nobody"), t("assignee.nobodyShort"));
  const name =
    value === null
      ? t("assignee.nobody")
      : isSelf
        ? t("assignee.you")
        : value.name;
  const shortName = value === null ? t("assignee.nobodyShort") : name;
  const isField = variant === "field";
  const user = {
    type: "user",
    avatarRef: userAvatarRef ?? (isSelf ? value.avatarRef : null),
  } as const;

  const choose = (key: string) => {
    if (key === current) return;
    if (key === USER) return onChange({ type: "user" });
    if (key === NONE) return onChange(null);
    onChange({ type: "agent", agentId: key.slice(agentKey("").length) });
  };

  return (
    <MenuRoot
      lazyMount
      unmountOnExit
      typeahead={false}
      onOpenChange={({ open }) => {
        if (!open) search.reset();
        onOpenChange?.(open);
      }}
      positioning={{
        placement: isField ? "bottom-start" : "bottom-end",
        sameWidth: isField,
      }}
    >
      <MenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size={isField ? "md" : "sm"}
          w={isField ? "full" : undefined}
          justifyContent={isField ? "flex-start" : undefined}
          ps={isField ? "2.5" : "1.5"}
          gap="2"
          minW={0}
          fontWeight="500"
          disabled={isBusy}
          aria-label={t("assignee.current", { name })}
          data-cy={dataCy}
        >
          <AssigneeAvatar
            assignee={isSelf ? user : value}
            size={isField ? 24 : 22}
          />
          <chakra.span
            truncate
            flex={isField ? "1" : undefined}
            textAlign="start"
          >
            {isField ? name : shortName}
          </chakra.span>
          <Icon boxSize={3.5} color="text.muted" aria-hidden>
            <FiChevronDown />
          </Icon>
        </Button>
      </MenuTrigger>
      <MenuContent
        minW="240px"
        maxH="320px"
        overflowY="auto"
        p="1.5"
        borderRadius="xl"
        portalled={portalled}
      >
        <OptionSearch
          search={search}
          empty={!you && !none && !visible.length}
        />
        <MenuRadioItemGroup
          value={current}
          onValueChange={(details) => choose(details.value)}
        >
          {you && (
            <MenuRadioItem value={USER} {...ITEM}>
              <AssigneeAvatar assignee={user} size={24} />
              <chakra.span truncate>{t("assignee.you")}</chakra.span>
            </MenuRadioItem>
          )}
          {visible.length > 0 ? (
            <chakra.div
              px="2.5"
              pt="2"
              pb="1"
              fontSize="2xs"
              fontWeight="600"
              color="text.muted"
              textTransform="uppercase"
              letterSpacing="0.04em"
              aria-hidden
            >
              {t("assignee.agents")}
            </chakra.div>
          ) : null}
          {visible.map((agent) => (
            <MenuRadioItem key={agent.id} value={agentKey(agent.id)} {...ITEM}>
              <AssigneeAvatar
                assignee={{ type: "agent", color: agent.color }}
                size={24}
              />
              <chakra.span truncate>{agent.name}</chakra.span>
            </MenuRadioItem>
          ))}
          {none && (you || visible.length > 0) && <MenuSeparator />}
          {none && (
            <MenuRadioItem value={NONE} {...ITEM}>
              <AssigneeAvatar assignee={null} size={24} />
              <chakra.span truncate>{t("assignee.nobody")}</chakra.span>
            </MenuRadioItem>
          )}
        </MenuRadioItemGroup>
      </MenuContent>
    </MenuRoot>
  );
});
