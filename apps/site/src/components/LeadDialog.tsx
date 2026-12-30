import { useRef } from "react";
import { CloseButton, Dialog, Portal } from "@chakra-ui/react";
import type { SiteLeadSource } from "@kacto/shared-types";
import { LeadForm, type Registration } from "./LeadForm";
import { useMediaQuery } from "../hooks/useMediaQuery";

type Props = Registration & {
  open: boolean;
  source: SiteLeadSource;
  opener: HTMLElement | null;
  close: () => void;
};

export function LeadDialog({
  open,
  opener,
  close,
  source,
  ...registration
}: Props) {
  const content = useRef<HTMLDivElement>(null);
  const phone = useMediaQuery("(max-width: 48rem)");
  return (
    <Dialog.Root
      open={open}
      onOpenChange={({ open }) => {
        if (!open) close();
      }}
      initialFocusEl={() =>
        content.current?.querySelector<HTMLElement>(
          "input[name='name'], button",
        ) ?? null
      }
      finalFocusEl={() => opener}
      lazyMount
      unmountOnExit
      scrollBehavior="inside"
      placement={phone ? "bottom" : "center"}
      motionPreset={phone ? "slide-in-bottom" : "scale"}
    >
      <Portal>
        <Dialog.Backdrop />
        <Dialog.Positioner>
          <Dialog.Content
            ref={content}
            w="full"
            maxW={{ base: "100%", md: "448px" }}
            mx="0"
            my="0"
            borderRadius={{ base: "24px 24px 0 0", md: "24px" }}
            maxH="95dvh"
            pb="env(safe-area-inset-bottom)"
          >
            <Dialog.Header display="block" p="28px 50px 0 26px" border="none">
              <Dialog.Title
                fontSize="24px"
                letterSpacing="-.035em"
                fontWeight="500"
              >
                Lista de espera do Kacto
              </Dialog.Title>
              {!registration.joined && (
                <Dialog.Description fontSize="15px" mt="2">
                  {import.meta.env.MODE === "review"
                    ? "Nesta prévia, o formulário está disponível apenas para visualização."
                    : "Deixe seu contato. Vamos avisar quando abrir uma vaga para implementação."}
                </Dialog.Description>
              )}
            </Dialog.Header>
            <Dialog.Body p="22px 26px 26px">
              <LeadForm source={source} {...registration} />
            </Dialog.Body>
            <Dialog.CloseTrigger asChild top="16px" insetEnd="14px">
              <CloseButton size="sm" aria-label="Fechar" />
            </Dialog.CloseTrigger>
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  );
}
