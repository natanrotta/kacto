import type { ReactNode } from "react";
import { chakra, Flex, Text } from "@chakra-ui/react";
import { Fx } from "../motion/Fx";
import { RevealText } from "../motion/RevealText";

type SectionHeadingProps = {
  title: ReactNode;
  titleAccent?: ReactNode;
  lede?: ReactNode;
  tone?: "light" | "ink";
};

/** The display size and tracking every section title shares. */
export const SECTION_TITLE = {
  m: "0",
  fontSize: "clamp(34px, 4.4vw, 58px)",
  lineHeight: "1.04",
  letterSpacing: "-0.04em",
  fontWeight: "500",
  css: { textWrap: "balance" },
} as const;

export const SectionHeading = ({
  title,
  titleAccent,
  lede,
  tone = "light",
}: SectionHeadingProps) => {
  const ink = tone === "ink";
  return (
    <Flex direction="column" align="flex-start" gap="20px" maxW="1040px">
      <RevealText {...SECTION_TITLE} color={ink ? "onInk" : "text.primary"}>
        {title}
        {/* The space is its own child: inside the accent's word box it would
            collapse against the inline-block edge. */}
        {titleAccent && " "}
        {titleAccent && (
          <chakra.span color={ink ? "onInk.soft" : "text.muted"}>
            {titleAccent}
          </chakra.span>
        )}
      </RevealText>
      {lede && (
        <Fx delay={2}>
          <Text
            m="0"
            fontSize="clamp(16px, 1.3vw, 18px)"
            lineHeight="1.6"
            color={ink ? "onInk.soft" : "text.secondary"}
            maxW="720px"
            css={{ textWrap: "pretty" }}
          >
            {lede}
          </Text>
        </Fx>
      )}
    </Flex>
  );
};
