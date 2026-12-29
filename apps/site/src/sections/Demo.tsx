import { useEffect, useRef, useState } from "react";
import { Box, chakra, Flex, Grid, Text } from "@chakra-ui/react";
import { Bot, Kanban, MessagesSquare, Play } from "lucide-react";
import { SectionHeading } from "../components/SectionHeading";
import { SectionShell } from "../components/SectionShell";
import { useMediaQuery } from "../hooks/useMediaQuery";
import { usePrefersReducedMotion } from "../hooks/usePrefersReducedMotion";
import { Fx } from "../motion/Fx";
import { useInView } from "../motion/useInView";
import inbox from "../assets/inbox.mp4";
import inboxPoster from "../assets/inbox.webp";
import inboxMobile from "../assets/inbox-mobile.mp4";
import inboxMobilePoster from "../assets/inbox-mobile.webp";
import pipeline from "../assets/pipeline.mp4";
import pipelinePoster from "../assets/pipeline.webp";
import pipelineMobile from "../assets/pipeline-mobile.mp4";
import pipelineMobilePoster from "../assets/pipeline-mobile.webp";
import agents from "../assets/ai-actions.mp4";
import agentsPoster from "../assets/ai-actions.webp";
import agentsMobile from "../assets/ai-actions-mobile.mp4";
import agentsMobilePoster from "../assets/ai-actions-mobile.webp";

const demos = [
  {
    title: "Conversas",
    Icon: MessagesSquare,
    src: inbox,
    poster: inboxPoster,
    mobile: inboxMobile,
    mobilePoster: inboxMobilePoster,
    text: "Marina pediu um orçamento pelo WhatsApp. Sua equipe vê o histórico e confirma a visita sem fazer a cliente repetir tudo.",
    label:
      "No Kacto, a equipe consulta a conversa com Marina e prepara a confirmação da visita.",
  },
  {
    title: "Agentes de IA",
    Icon: Bot,
    src: agents,
    poster: agentsPoster,
    mobile: agentsMobile,
    mobilePoster: agentsMobilePoster,
    text: "A agente Lia pode tirar dúvidas sobre o projeto. Quando Marina pede uma visita, Lia passa a conversa para a Laura, da equipe comercial.",
    label:
      "O especialista ajusta as permissões e as instruções de repasse da agente Lia.",
  },
  {
    title: "Funil de vendas",
    Icon: Kanban,
    src: pipeline,
    poster: pipelinePoster,
    mobile: pipelineMobile,
    mobilePoster: pipelineMobilePoster,
    text: "Laura move a oportunidade de Marina para a próxima etapa. A equipe vê quem cuida da venda, quanto ela vale e há quanto tempo está parada.",
    label:
      "O negócio de Marina passa de Novos contatos para Qualificação no funil.",
  },
];

function Film({ demo }: { demo: (typeof demos)[number] }) {
  const ref = useRef<HTMLVideoElement>(null);
  const phone = useMediaQuery("(max-width: 600px)");
  const visible = useInView(ref, 0.55);
  const reduced = usePrefersReducedMotion();
  useEffect(() => {
    const player = ref.current;
    if (!player) return;
    if (visible && !reduced)
      void player.play().catch(() => {
        /* Native controls remain available. */
      });
    return () => player.pause();
  }, [visible, reduced, phone]);
  return (
    <chakra.video
      ref={ref}
      src={phone ? demo.mobile : demo.src}
      poster={phone ? demo.mobilePoster : demo.poster}
      aria-label={demo.label}
      w="full"
      mx="auto"
      maxW={phone ? "min(396px, 49svh)" : "none"}
      aspectRatio={phone ? "396/570" : "1280/780"}
      display="block"
      preload="none"
      playsInline
      muted
      controls
      borderRadius={{ base: "12px", md: "20px" }}
      boxShadow="panel"
      animation="site-film-in .4s ease-out"
    />
  );
}

export function Demo() {
  const [index, select] = useState(0);
  const desktop = useMediaQuery("(min-width: 62rem)");
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const demo = demos[index];
  return (
    <SectionShell
      id="produto"
      maxW="1240px"
      py={{ base: 12, lg: 20 }}
      rails={false}
    >
      <SectionHeading
        title="O cliente pediu um orçamento."
        titleAccent="Quem ficou de responder?"
        lede="WhatsApp aberto, planilha em dia e o cliente ainda esperando. Veja como a equipe divide o atendimento no Kacto."
      />
      <Grid
        mt={{ base: 8, lg: 14 }}
        templateColumns={{
          base: "minmax(0,1fr)",
          lg: "minmax(275px,.38fr) minmax(0,1fr)",
        }}
        gap={{ base: 5, lg: "5vw" }}
        alignItems="center"
      >
        <Fx>
          <Flex
            role="tablist"
            aria-label="Demonstrações do Kacto"
            aria-orientation={desktop ? "vertical" : "horizontal"}
            direction={{ base: "row", lg: "column" }}
            gap={{ base: "1", lg: "0" }}
          >
            {demos.map(({ title, Icon }, i) => {
              const on = index === i;
              return (
                <chakra.button
                  key={title}
                  type="button"
                  id={"tab-" + i}
                  role="tab"
                  aria-selected={on}
                  tabIndex={on ? 0 : -1}
                  ref={(el: HTMLButtonElement | null) => {
                    tabs.current[i] = el;
                  }}
                  aria-controls="demonstracao"
                  onClick={() => select(i)}
                  onKeyDown={(e) => {
                    const next: Record<string, number> = {
                      Home: 0,
                      End: demos.length - 1,
                      ArrowRight: i + 1,
                      ArrowLeft: i - 1,
                      ...(desktop ? { ArrowDown: i + 1, ArrowUp: i - 1 } : {}),
                    };
                    if (!(e.key in next)) return;
                    e.preventDefault();
                    const n = (next[e.key] + demos.length) % demos.length;
                    select(n);
                    tabs.current[n]?.focus();
                  }}
                  display="flex"
                  flex="1"
                  alignItems="center"
                  flexDirection={{ base: "column", sm: "row" }}
                  justifyContent={{ base: "center", lg: "start" }}
                  gap={{ base: "6px", lg: 3 }}
                  py={{ base: "12px", lg: 6 }}
                  rounded={{ base: "xl", lg: "none" }}
                  borderBottom={{ lg: "1px solid" }}
                  borderColor={{ lg: on ? "border.brand" : "border.subtle" }}
                  color={on ? "text.brand" : "text.secondary"}
                  bg={{
                    base: on ? "bg.brand.subtle" : "bg.subtle",
                    lg: "transparent",
                  }}
                  fontSize={{ base: "clamp(12px,3.2vw,16px)", lg: "21px" }}
                  letterSpacing="-.025em"
                  fontWeight="500"
                  _hover={{ color: "text.brand" }}
                >
                  <Icon size={20} aria-hidden />
                  {title}
                  {on && (
                    <Box hideBelow="lg" ml="auto">
                      <Play size={15} fill="currentColor" aria-hidden />
                    </Box>
                  )}
                </chakra.button>
              );
            })}
          </Flex>
          <Text
            aria-live="polite"
            mt={{ base: 4, lg: 6 }}
            fontSize={{ base: "16px", lg: "17px" }}
            minH={{ lg: "9em" }}
            lineHeight="1.6"
            color="text.secondary"
          >
            {demo.text}
          </Text>
        </Fx>
        <Fx
          role="tabpanel"
          tabIndex={0}
          id="demonstracao"
          aria-labelledby={"tab-" + index}
          minW="0"
        >
          <Film key={demo.src} demo={demo} />
        </Fx>
      </Grid>
    </SectionShell>
  );
}
