import { useState } from "react";
import { Button, Icon, chakra } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import {
  PopoverRoot,
  PopoverContent,
  PopoverTrigger,
} from "@/design-system/primitives/popover";
import { FiChevronDown } from "@/design-system/foundations/icons";
import type { Chat } from "../domain/entities/Conversation";
import { useAssignSector } from "../application/mutations/useSectorMutations";
import { SectorChoices } from "./SectorChoices";
import { SectorIcon } from "./SectorIcon";

export function ChatSectorMenu({
  chat,
}: {
  chat: Pick<Chat, "id" | "sector">;
}) {
  const { t } = useTranslation("conversations");
  const [open, setOpen] = useState(false);
  const assign = useAssignSector();
  const current = chat.sector?.id ?? "none";
  const name = chat.sector?.name ?? t("sector.none");
  return (
    <PopoverRoot
      open={open}
      onOpenChange={(e) => {
        if (!assign.isPending || !e.open) setOpen(e.open);
      }}
      positioning={{ placement: "bottom-end" }}
      lazyMount
      unmountOnExit
    >
      <PopoverTrigger asChild>
        <Button
          size="sm"
          variant="outline"
          minW="0"
          maxW="156px"
          ps="1.5"
          gap="1.5"
          aria-disabled={assign.isPending}
          aria-label={t("sector.current", { name })}
          title={name}
          data-cy="chat-sector"
        >
          <SectorIcon sector={chat.sector} />
          <chakra.span truncate display={{ base: "none", xl: "inline" }}>
            {name}
          </chakra.span>
          <Icon boxSize="3.5" color="text.muted">
            <FiChevronDown />
          </Icon>
        </Button>
      </PopoverTrigger>
      <PopoverContent
        aria-label={t("sector.label")}
        w="min(270px, calc(100vw - 24px))"
        maxH="min(340px, var(--available-height))"
        overflowY="auto"
        p="1.5"
        borderRadius="xl"
      >
        <SectorChoices
          current={current}
          onChoose={(id) => {
            setOpen(false);
            if (id && id !== current)
              assign.mutate({
                chatId: chat.id,
                sectorId: id === "none" ? null : id,
              });
          }}
        />
      </PopoverContent>
    </PopoverRoot>
  );
}
