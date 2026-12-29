import { useState } from "react";
import { Box, chakra, Flex, Grid, Text } from "@chakra-ui/react";
import { Plus } from "lucide-react";
import { faq } from "../content";
import { SectionHeading } from "../components/SectionHeading";
import { SectionShell } from "../components/SectionShell";
import { Fx } from "../motion/Fx";
import { below } from "../theme/breakpoints";

const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";

export const Faq = () => {
  const [open, setOpen] = useState(0);

  return (
    <SectionShell id="duvidas" tone="surface">
      <Grid
        templateColumns="minmax(0, .8fr) minmax(0, 1.4fr)"
        gap="64px"
        alignItems="start"
        css={{ [below[900]]: { gridTemplateColumns: "1fr", gap: "40px" } }}
      >
        <Flex
          direction="column"
          position="sticky"
          top="110px"
          css={{ [below[900]]: { position: "relative", top: "auto" } }}
        >
          <SectionHeading title="Dúvidas frequentes" />
        </Flex>
        <Fx>
          <Box
            borderRadius="2xl"
            bg="bg.surface"
            border="1px solid"
            borderColor="border.subtle"
            boxShadow="card"
            overflow="hidden"
          >
            {faq.map((item, k) => {
              const isOpen = open === k;
              return (
                <Box
                  key={k}
                  borderTop={k === 0 ? "0" : "1px solid"}
                  borderColor="border.subtle"
                >
                  <chakra.button
                    type="button"
                    id={`faq-q-${k}`}
                    aria-expanded={isOpen}
                    aria-controls={`faq-a-${k}`}
                    onClick={() => setOpen(isOpen ? -1 : k)}
                    w="100%"
                    display="flex"
                    alignItems="center"
                    justifyContent="space-between"
                    gap="20px"
                    py="22px"
                    px={{ base: "18px", md: "26px" }}
                    border="0"
                    bg="transparent"
                    textAlign="left"
                    cursor="pointer"
                    color="text.primary"
                    transition={`background-color .3s ${EASE}`}
                    _hover={{ bg: "bg.subtle" }}
                    _focusVisible={{
                      outline: "2px solid",
                      outlineColor: "brand.500",
                      outlineOffset: "-2px",
                    }}
                  >
                    <chakra.span
                      fontSize="17px"
                      fontWeight="500"
                      letterSpacing="-0.015em"
                    >
                      {item.q}
                    </chakra.span>
                    <Box
                      as="span"
                      flex="none"
                      display="grid"
                      placeItems="center"
                      w="30px"
                      h="30px"
                      borderRadius="md"
                      border="1px solid"
                      borderColor={isOpen ? "border.brand" : "border.subtle"}
                      bg={isOpen ? "bg.brand.subtle" : "bg.surface"}
                      color={isOpen ? "text.brand" : "text.secondary"}
                      transform={isOpen ? "rotate(45deg)" : "none"}
                      transition={`transform .4s ${EASE}, background-color .3s ${EASE}, border-color .3s ${EASE}, color .3s ${EASE}`}
                    >
                      <Plus size={14} strokeWidth={2.2} aria-hidden />
                    </Box>
                  </chakra.button>
                  <Box
                    id={`faq-a-${k}`}
                    role="region"
                    aria-labelledby={`faq-q-${k}`}
                    display="grid"
                    gridTemplateRows={isOpen ? "1fr" : "0fr"}
                    transition={`grid-template-rows .45s ${EASE}`}
                    // A closed answer must not take Tab stops or be read out.
                    inert={!isOpen}
                  >
                    <Box overflow="hidden">
                      <Text
                        m="0"
                        pl={{ base: "18px", md: "26px" }}
                        pr="72px"
                        pb="24px"
                        fontSize="15.5px"
                        lineHeight="1.65"
                        color="text.secondary"
                        opacity={isOpen ? 1 : 0}
                        transition={`opacity .35s ${EASE}`}
                        css={{ [below[760]]: { pr: "18px" } }}
                      >
                        {item.a}
                      </Text>
                    </Box>
                  </Box>
                </Box>
              );
            })}
          </Box>
        </Fx>
      </Grid>
    </SectionShell>
  );
};
