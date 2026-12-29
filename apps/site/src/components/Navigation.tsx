import { useEffect, useState } from "react";
import { Box, chakra, Flex } from "@chakra-ui/react";
import {
  ArrowUpRight,
  CircleHelp,
  House,
  Layers,
  PanelsTopLeft,
} from "lucide-react";
import { below, wide } from "../theme/breakpoints";
import { TAB_BAR_GAP, TAB_BAR_HEIGHT } from "../theme/tabBar";
import { leadTrigger, type OpenWaitlist } from "./lead";
import { Brand } from "./Brand";

const items = [
  { id: "inicio", label: "Início", Icon: House },
  { id: "produto", label: "O Kacto", Icon: PanelsTopLeft },
  { id: "implementacao", label: "Implementação", Icon: Layers },
  { id: "duvidas", label: "Dúvidas", Icon: CircleHelp },
];

function useNavigation() {
  const [state, setState] = useState({
    scrolled: false,
    active: 0,
    atForm: false,
  });
  useEffect(() => {
    const sections = items.map(({ id }) => document.getElementById(id)!);
    const closing = document.getElementById("lista")!;
    let frame = 0;
    function update() {
      frame = 0;
      const scrolled = window.innerWidth > 1000 && window.scrollY > 50;
      const atForm =
        closing.getBoundingClientRect().top < window.innerHeight - 50;
      const active = sections.reduce(
        (prev, section, i) =>
          section.getBoundingClientRect().top <= window.innerHeight * 0.35
            ? i
            : prev,
        0,
      );
      setState((prev) =>
        prev.active === active &&
        prev.atForm === atForm &&
        prev.scrolled === scrolled
          ? prev
          : { active, scrolled, atForm },
      );
    }
    function queue() {
      if (!frame) frame = requestAnimationFrame(update);
    }
    update();
    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", queue);
    return () => {
      window.removeEventListener("scroll", queue);
      window.removeEventListener("resize", queue);
      window.cancelAnimationFrame(frame);
    };
  }, []);
  return state;
}

export function Navigation({
  open,
  dialogOpen,
}: {
  open: OpenWaitlist;
  dialogOpen: boolean;
}) {
  const { scrolled, active, atForm } = useNavigation();
  const hideBar = atForm || dialogOpen;
  return (
    <>
      <chakra.header
        position="fixed"
        top="0"
        insetX="0"
        zIndex="40"
        p="14px clamp(12px,3vw,32px) 0"
        pointerEvents="none"
        css={{ [below[1000]]: { position: "absolute", pt: "10px" } }}
      >
        <Flex
          mx="auto"
          justify="space-between"
          align="center"
          pointerEvents="auto"
          maxW={scrolled ? "1160px" : "1600px"}
          h="60px"
          pl="18px"
          pr="8px"
          borderRadius="18px"
          bg={scrolled ? "rgba(255,255,255,.94)" : "transparent"}
          color={scrolled ? "text.primary" : "white"}
          backdropFilter={scrolled ? "blur(16px) saturate(150%)" : undefined}
          boxShadow={scrolled ? "glassBar" : undefined}
          transition="background .3s, color .3s, box-shadow .3s, max-width .55s cubic-bezier(.2,.8,.2,1)"
          css={{
            [below[1000]]: {
              h: "52px",
              px: "4px",
              bg: "transparent",
              boxShadow: "none",
              backdropFilter: "none",
            },
          }}
        >
          <Brand reversed={!scrolled} />
          <Flex
            as="nav"
            aria-label="Navegação principal"
            position="absolute"
            left="50%"
            transform="translateX(-50%)"
            gap="1"
            fontWeight="500"
            fontSize="15px"
            css={{ [below[1000]]: { display: "none" } }}
          >
            {items.slice(1).map(({ label, id }, i) => (
              <chakra.a
                key={id}
                href={"#" + id}
                py="2"
                px="4"
                rounded="full"
                transition="background .22s"
                aria-current={
                  active === i + 1 && !atForm ? "location" : undefined
                }
                css={{
                  "&[aria-current=location]": {
                    bg: "bg.brand.subtle",
                    color: "text.brand",
                  },
                }}
                _hover={{ bg: scrolled ? "bg.subtle" : "whiteAlpha.200" }}
              >
                {label}
              </chakra.a>
            ))}
          </Flex>
          <chakra.a
            href="#lista"
            onClick={leadTrigger(open, "header")}
            display="flex"
            alignItems="center"
            gap="2"
            bg={scrolled ? "bg.brand.solid" : "white"}
            color={scrolled ? "white" : "ink"}
            rounded="full"
            px="5"
            h="43px"
            fontSize="15px"
            fontWeight="500"
            _hover={{ transform: "translateY(-2px)" }}
            transition="transform .2s"
            css={{
              [below[1000]]: { height: "38px", px: "15px", fontSize: "14px" },
            }}
          >
            Lista de espera <ArrowUpRight size={16} aria-hidden />
          </chakra.a>
        </Flex>
      </chakra.header>
      <Flex
        as="nav"
        aria-label="Navegação móvel"
        position="fixed"
        bottom={`calc(env(safe-area-inset-bottom) + ${TAB_BAR_GAP}px)`}
        insetX="12px"
        maxW="340px"
        h={TAB_BAR_HEIGHT + "px"}
        mx="auto"
        align="center"
        bg="white"
        rounded="full"
        px="6px"
        boxShadow="glassBar"
        border="1px solid"
        borderColor="border.subtle"
        zIndex="40"
        inert={hideBar}
        aria-hidden={hideBar || undefined}
        transform={hideBar ? "translateY(150%)" : "none"}
        opacity={hideBar ? 0 : 1}
        transition="transform .45s cubic-bezier(.2,.8,.2,1), opacity .2s"
        css={{ [wide]: { display: "none" } }}
      >
        <Flex position="relative" flex="1">
          <Box
            position="absolute"
            insetY="0"
            left={active * 25 + "%"}
            w="25%"
            px="1"
            transition="left .45s cubic-bezier(.22,1.3,.36,1)"
            pointerEvents="none"
          >
            <Box mx="auto" boxSize="46px" rounded="full" bg="bg.brand.subtle" />
          </Box>
          {items.map(({ id, label, Icon }, index) => (
            <chakra.a
              key={id}
              position="relative"
              href={"#" + id}
              aria-current={index === active ? "location" : undefined}
              aria-label={label}
              flex="1"
              display="grid"
              placeItems="center"
              h="46px"
              color={active === index ? "text.brand" : "text.secondary"}
            >
              <Icon size={21} aria-hidden />
            </chakra.a>
          ))}
        </Flex>
        <chakra.a
          href="#lista"
          onClick={leadTrigger(open, "mobile-bar")}
          aria-label="Lista de espera"
          display="grid"
          placeItems="center"
          boxSize="46px"
          rounded="full"
          bg="bg.brand.solid"
          color="white"
        >
          <ArrowUpRight size={22} aria-hidden />
        </chakra.a>
      </Flex>
    </>
  );
}
