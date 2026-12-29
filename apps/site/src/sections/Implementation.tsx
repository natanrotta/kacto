import { Box, chakra, Flex, Grid, Text } from "@chakra-ui/react";
import { KeyRound, MessagesSquare, Workflow } from "lucide-react";
import { SectionHeading } from "../components/SectionHeading";
import { SectionShell } from "../components/SectionShell";
import { implementation } from "../content";
import { Fx } from "../motion/Fx";
import { liquidGlass } from "../theme/liquidGlass";

const icons = [MessagesSquare, Workflow, KeyRound];

export function Implementation() {
  return (
    <SectionShell
      id="implementacao"
      tone="ink"
      glow="radial-gradient(ellipse at 80% 5%,rgba(64,144,91,.28),transparent 55%)"
    >
      <SectionHeading
        title="Você contrata a implementação."
        titleAccent="O CRM fica com a sua empresa."
        tone="ink"
      />
      <Grid
        mt={{ base: 10, lg: 16 }}
        templateColumns={{ base: "1fr", lg: "repeat(3,1fr)" }}
        gap={{ base: 10, lg: 12 }}
      >
        {implementation.map(({ title, text }, i) => {
          const Icon = icons[i];
          return (
            <Fx key={title} delay={i * 2}>
              <Flex align="center" gap="4" mb="6" color="leaf">
                <Flex
                  rounded="full"
                  boxSize="54px"
                  align="center"
                  justify="center"
                  {...liquidGlass}
                >
                  <Icon aria-hidden size={24} strokeWidth={1.6} />
                </Flex>
                <Box flex="1" h="1px" bg="onInk.border" />
                <Text fontFamily="mono" fontSize="14px">
                  0{i + 1}
                </Text>
              </Flex>
              <chakra.h3
                fontSize="clamp(23px,2vw,28px)"
                letterSpacing="-.035em"
                fontWeight="500"
                maxW="340px"
                lineHeight="1.18"
              >
                {title}
              </chakra.h3>
              <Text mt="4" color="onInk.soft" fontSize="17px" lineHeight="1.6">
                {text}
              </Text>
            </Fx>
          );
        })}
      </Grid>
      <Fx
        mt={{ base: 12, lg: 16 }}
        pt="7"
        borderTop="1px solid"
        borderColor="onInk.border"
      >
        <Text
          maxW="820px"
          fontSize={{ base: "18px", md: "23px" }}
          letterSpacing="-.02em"
          lineHeight="1.45"
        >
          O Kacto continua recebendo atualizações.{" "}
          <chakra.span color="onInk.soft">
            Se o seu processo mudar, você pode contratar novas funções sob
            medida.
          </chakra.span>
        </Text>
      </Fx>
    </SectionShell>
  );
}
