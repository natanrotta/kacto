import { useEffect, useRef, useState } from "react";
import { Box, chakra, Flex, Heading, Text } from "@chakra-ui/react";
import {
  ArrowRight,
  Bot,
  CalendarClock,
  Contact,
  Handshake,
  Inbox,
  Kanban,
  Mail,
  MessageCircle,
  Pause,
  Play,
  Puzzle,
  Users,
  Workflow,
} from "lucide-react";
import mobileFilm from "../assets/kacto-mobile.mp4";
import film from "../assets/kacto.mp4";
import portraitPoster from "../assets/kacto-mobile.webp";
import poster from "../assets/kacto.webp";
import { hero as c } from "../content";
import { leadTrigger, type OpenWaitlist } from "../components/lead";
import { useMediaQuery } from "../hooks/useMediaQuery";
import { liquidGlass } from "../theme/liquidGlass";
import { usePrefersReducedMotion } from "../hooks/usePrefersReducedMotion";
import { playLoop } from "../motion/ambient";
import { useMotion } from "../motion/gsap";
import { useInView } from "../motion/useInView";
import { useMagnetic } from "../motion/useMagnetic";
import { below } from "../theme/breakpoints";
import { TAB_BAR_RESERVE } from "../theme/tabBar";

const features = [
  [MessageCircle, "WhatsApp"],
  [Bot, "Agentes de IA"],
  [Kanban, "Funil de vendas"],
  [Inbox, "Instagram"],
  [Contact, "Contatos"],
  [Mail, "Campanhas de e-mail"],
  [Workflow, "Automações"],
  [Users, "Equipes"],
  [CalendarClock, "Mensagens agendadas"],
  [Puzzle, "Integrações"],
] as const;

export function Hero({ open }: { open: OpenWaitlist }) {
  const portrait = useMediaQuery("(max-aspect-ratio: 3/4)");
  const reduced = usePrefersReducedMotion();
  const [paused, setPaused] = useState(false);
  const scene = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const loop = useRef<Animation | null>(null);
  const visible = useInView(scene, 0);

  const cta = useMagnetic<HTMLAnchorElement>(6);
  useMotion(
    ({ gsap }) => {
      const el = scene.current;
      if (!el || reduced) return;
      gsap.to(el, {
        scale: 0.96,
        borderRadius: "32px",
        ease: "none",
        scrollTrigger: {
          trigger: el,
          start: "top top",
          end: "35% top",
          scrub: 0.3,
        },
      });
    },
    { dependencies: [reduced] },
  );

  useEffect(() => {
    if (reduced || !track.current) return;
    const animation = playLoop(
      track.current,
      [{ transform: "translateX(0)" }, { transform: "translateX(-50%)" }],
      { duration: 58000, easing: "linear" },
    );
    loop.current = animation;
    return () => {
      animation?.cancel();
      loop.current = null;
    };
  }, [reduced]);

  useEffect(() => {
    const player = video.current;
    if (!player || reduced) return;
    if (visible && !paused) {
      loop.current?.play();
      void player.play().catch(() => {
        /* The poster stays visible if autoplay is blocked. */
      });
    } else {
      loop.current?.pause();
      player.pause();
    }
    return () => player.pause();
  }, [visible, paused, reduced, portrait]);

  return (
    <Box id="inicio">
      <Flex
        ref={scene}
        position="relative"
        overflow="hidden"
        minH="100svh"
        bg="ink"
        direction="column"
        justify="center"
        align="center"
        color="white"
        pt="104px"
        pb="112px"
        transformOrigin="center bottom"
        css={{
          [below[1000]]: { pt: "84px", pb: `calc(88px + ${TAB_BAR_RESERVE})` },
        }}
      >
        <chakra.video
          ref={video}
          aria-hidden
          muted
          playsInline
          loop
          preload="none"
          src={reduced ? undefined : portrait ? mobileFilm : film}
          poster={portrait ? portraitPoster : poster}
          position="absolute"
          inset="0"
          w="full"
          h="full"
          objectFit="cover"
        />
        <Box
          position="absolute"
          inset="0"
          bgImage="linear-gradient(180deg,rgba(4,16,13,.65),rgba(5,17,16,.57) 25%,rgba(5,16,14,.61) 64%,rgba(2,14,11,.84))"
        />
        <Box
          position="absolute"
          inset="58% 0 0"
          opacity=".16"
          bgImage="radial-gradient(circle, white 1px, transparent 1.5px)"
          bgSize="11px 11px"
          css={{
            maskImage:
              "radial-gradient(ellipse at bottom right, black, transparent 62%)",
          }}
        />
        <Flex
          direction="column"
          align="center"
          textAlign="center"
          position="relative"
          px="4"
          css={{
            "@media (prefers-reduced-motion: no-preference)": {
              "& h1 > span": {
                animation: "site-hero-word .85s cubic-bezier(.16,1,.3,1) both",
              },
              "& h1 > span:nth-of-type(2)": { animationDelay: ".09s" },
              "& > :not(h1, p)": {
                animation: "site-hero-rise .85s ease-out .22s backwards",
              },
            },
          }}
        >
          <Flex
            {...liquidGlass}
            align="center"
            gap="2.5"
            p="8px 16px"
            rounded="full"
            mb="6"
            fontSize="14px"
            fontWeight="500"
          >
            <Handshake aria-hidden size={18} /> {c.badge}
          </Flex>
          <Heading
            as="h1"
            fontSize="clamp(26px,min(11.1vw, 10.5svh, 6vw + 2rem),96px)"
            lineHeight="1.04"
            letterSpacing="-.055em"
            fontWeight="500"
            color="white"
          >
            <chakra.span display="block">{c.title}</chakra.span>{" "}
            <chakra.span
              display="block"
              fontFamily="Georgia, 'Times New Roman', serif"
              fontSize="1.09em"
              fontStyle="italic"
              fontWeight="400"
              letterSpacing="-.052em"
            >
              {c.accent}
            </chakra.span>
          </Heading>
          <Text
            mt="5"
            maxW="530px"
            fontSize={{ base: "16px", md: "19px" }}
            lineHeight="1.45"
            css={{ textWrap: "balance" }}
          >
            {c.lede}
          </Text>
          <chakra.a
            ref={cta}
            href="#lista"
            onClick={leadTrigger(open, "hero")}
            display="inline-flex"
            alignItems="center"
            gap="3"
            mt="8"
            bg="white"
            boxShadow="0 0 0 5px rgba(255,255,255,.17), 0 0 0 6px rgba(255,255,255,.36), 0 9px 32px rgba(0,0,0,.16)"
            color="ink"
            borderRadius="full"
            px="7"
            py="3.5"
            fontSize="16px"
            fontWeight="600"
            _hover={{ bg: "bg.brand.subtle" }}
          >
            {c.action} <ArrowRight size={18} aria-hidden />
          </chakra.a>
        </Flex>
        <Flex
          position="absolute"
          bottom="7"
          w="full"
          align="center"
          gap="2"
          pr={reduced ? "0" : "4"}
          css={{ [below[1000]]: { bottom: TAB_BAR_RESERVE } }}
        >
          <Box
            minW="0"
            flex="1"
            overflowX={reduced ? "auto" : "hidden"}
            css={
              !reduced
                ? {
                    maskImage:
                      "linear-gradient(to right,transparent,black 9%,black 91%,transparent)",
                  }
                : undefined
            }
          >
            <Flex ref={track} w="max-content">
              {(reduced ? [0] : [0, 1]).map((row) => (
                <chakra.ul
                  key={row}
                  aria-hidden={row === 1}
                  display="flex"
                  minW="100vw"
                  justifyContent="space-around"
                  listStyle="none"
                >
                  {features.map(([Icon, name]) => (
                    <chakra.li
                      key={name}
                      display="flex"
                      alignItems="center"
                      gap="3"
                      px={{ base: "3", md: "5" }}
                      fontSize="15px"
                      whiteSpace="nowrap"
                    >
                      <Flex
                        as="span"
                        {...liquidGlass}
                        rounded="full"
                        boxSize="9"
                        align="center"
                        justify="center"
                        border="1px solid"
                        borderColor="whiteAlpha.200"
                      >
                        <Icon size={18} aria-hidden />
                      </Flex>
                      {name}
                    </chakra.li>
                  ))}
                </chakra.ul>
              ))}
            </Flex>
          </Box>
          {!reduced && (
            <chakra.button
              type="button"
              aria-label={
                paused
                  ? "Reproduzir vídeo e animações"
                  : "Pausar vídeo e animações"
              }
              onClick={() => setPaused(!paused)}
              display="grid"
              {...liquidGlass}
              placeItems="center"
              boxSize="11"
              rounded="full"
              cursor="pointer"
              _hover={{ bg: "whiteAlpha.200" }}
            >
              {paused ? <Play size={16} /> : <Pause size={16} />}
            </chakra.button>
          )}
        </Flex>
      </Flex>
    </Box>
  );
}
