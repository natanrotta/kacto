import { useCopy } from "../content";
import { chakra } from "@chakra-ui/react";
import onDark from "../../../web/public/kacto-logo.svg";
import onLight from "../../../web/public/kacto-logo-light.svg";

export function Brand({ reversed = false }: { reversed?: boolean }) {
  const { nav } = useCopy();
  return (
    <chakra.a
      href="#inicio"
      aria-label={"Kacto CRM, " + nav.home}
      flexShrink="0"
    >
      <chakra.img
        src={(reversed ? onDark : onLight) + "#motion"}
        alt="Kacto"
        w={{ base: "90px", md: "108px" }}
        aspectRatio="1574/487"
      />
    </chakra.a>
  );
}
