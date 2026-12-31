import { ContactPanel } from "./ContactPanel";
import { useCopy } from "../content";
import { useRef } from "react";
import { CloseButton, Dialog, Portal } from "@chakra-ui/react";
import type { SiteLeadSource } from "@kacto/shared-types";
import type { Registration } from "./LeadForm";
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
  const { form } = useCopy();

  const content = useRef<HTMLDivElement>(null);
  const phone = useMediaQuery("(max-width: 760px)");
  return (
    <Dialog.Root
      open={open}
      onOpenChange={({ open }) => {
        if (!open) close();
      }}
      initialFocusEl={() =>
        content.current?.querySelector<HTMLElement>(
          "input[name='name']:enabled, button:enabled",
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
            maxW={phone ? "100%" : "min(960px, 94vw)"}
            overflow="hidden"
            mx="0"
            my="0"
            borderRadius={phone ? "24px 24px 0 0" : "28px"}
            maxH="95dvh"
            pb="env(safe-area-inset-bottom)"
          >
            <Dialog.Body p="0">
              <ContactPanel dialog source={source} {...registration} />
            </Dialog.Body>
            <Dialog.CloseTrigger asChild top="16px" insetEnd="14px">
              <CloseButton
                rounded="full"
                bg="white"
                size="sm"
                aria-label={form.close}
              />
            </Dialog.CloseTrigger>
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  );
}
