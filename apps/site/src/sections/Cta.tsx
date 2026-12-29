import { Box, chakra, Grid, Text } from "@chakra-ui/react";
import { LeadForm, type Registration } from "../components/LeadForm";
import { SECTION_TITLE } from "../components/SectionHeading";
import { RevealText } from "../motion/RevealText";
import { greenSurface } from "../theme/greenSurface";

export function Cta(registration: Registration) {
  return (
    <chakra.section
      id="lista"
      css={greenSurface}
      px="5%"
      py="clamp(64px,8vw,116px)"
    >
      <Grid
        maxW="1120px"
        mx="auto"
        templateColumns={{ base: "1fr", md: "1fr 1fr" }}
        gap={{ base: 8, md: "7vw" }}
        alignItems="center"
      >
        <Box color="white">
          <RevealText {...SECTION_TITLE}>
            Qual parte do seu atendimento mais precisa mudar?
          </RevealText>
          <Text
            mt="5"
            maxW="425px"
            fontSize="clamp(16px,1.6vw,20px)"
            lineHeight="1.55"
          >
            Vamos começar por aí. Quando abrir uma vaga para implementação, um
            especialista vai conversar com você sobre a sua operação.
          </Text>
        </Box>
        <Box
          bg="bg.surface"
          p="clamp(22px,3vw,42px)"
          rounded="24px"
          boxShadow="panel"
        >
          {!registration.joined && (
            <chakra.h3
              fontSize="24px"
              fontWeight="500"
              letterSpacing="-.035em"
              mb="6"
            >
              Lista de espera do Kacto
            </chakra.h3>
          )}
          <LeadForm source="cta" {...registration} />
        </Box>
      </Grid>
    </chakra.section>
  );
}
