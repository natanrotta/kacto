import { useLayoutEffect, useState } from "react";
import { ArrowUp } from "lucide-react";
import { chakra, Flex } from "@chakra-ui/react";
import type { SiteLeadSource } from "@kacto/shared-types";
import icon from "../../web/public/kacto-icon.svg";
import { Brand } from "./components/Brand";
import { Navigation } from "./components/Navigation";
import { LeadDialog } from "./components/LeadDialog";
import type { OpenWaitlist } from "./components/lead";
import { Cta } from "./sections/Cta";
import { Demo } from "./sections/Demo";
import { Faq } from "./sections/Faq";
import { Hero } from "./sections/Hero";
import { Implementation } from "./sections/Implementation";

export function App() {
  // The browser may look for the fragment before React mounts the sections.
  useLayoutEffect(() => {
    const id = window.location.hash.slice(1);
    if (!id) return;
    const section = document.getElementById(id);
    if (section?.matches("main section, #inicio")) {
      section.scrollIntoView({ behavior: "instant" });
    }
  }, []);

  const [joined, setJoined] = useState(false);
  const [dialog, setDialog] = useState<{
    open: boolean;
    source: SiteLeadSource;
    opener: HTMLElement | null;
  }>({ open: false, source: "hero", opener: null });
  const open: OpenWaitlist = (source, opener) =>
    setDialog({ open: true, source, opener });
  const registration = { joined, onJoined: () => setJoined(true) };

  return (
    <>
      <link rel="icon" type="image/svg+xml" href={icon} />
      <Navigation open={open} dialogOpen={dialog.open} />
      <main>
        <Hero open={open} />
        <Demo />
        <Implementation />
        <Faq />
        <Cta {...registration} />
      </main>
      <Flex
        as="footer"
        maxW="1200px"
        mx="auto"
        px="5"
        py="10"
        align="center"
        justify="space-between"
      >
        <Brand />
        <chakra.a
          href="#inicio"
          display="flex"
          gap="2"
          alignItems="center"
          color="text.secondary"
          fontWeight="500"
          fontSize="15px"
        >
          Voltar ao topo <ArrowUp size={16} aria-hidden />
        </chakra.a>
      </Flex>
      <LeadDialog
        {...dialog}
        {...registration}
        close={() => setDialog({ ...dialog, open: false })}
      />
    </>
  );
}
