import { type ReactNode, useRef } from "react";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { useMotion } from "../motion/gsap";
import { Box, chakra, type BoxProps } from "@chakra-ui/react";

type SectionShellProps = Omit<BoxProps, "children"> & {
  id?: string;
  tone?: "surface" | "ink";
  /** Extra `background-image` layered under the content — a section's halo. */
  glow?: string;
  /** Width of the content column. */
  maxW?: string;
  rails?: boolean;
  children: ReactNode;
};

export const SectionShell = ({
  id,
  tone = "surface",
  glow,
  maxW = "1200px",
  rails = true,
  children,
  ...rest
}: SectionShellProps) => {
  const ink = tone === "ink";
  const line = ink ? "onInk.border" : "border.subtle";
  const ref = useRef<HTMLElement>(null);
  const reduced = usePrefersReducedMotion();

  // As the band arrives its top rule draws out from the centre, the rails
  // grow down from it, and the halo drifts slower than the page.
  useMotion(
    ({ gsap }) => {
      if (reduced || !ref.current) return;
      const el = ref.current;
      if (rails) {
        gsap.fromTo(
          el.querySelector("[data-rule]"),
          { scaleX: 0 },
          {
            scaleX: 1,
            ease: "none",
            scrollTrigger: {
              trigger: el,
              start: "top 95%",
              end: "top 45%",
              scrub: 0.5,
            },
          },
        );
        gsap.fromTo(
          el.querySelector("[data-rails]"),
          { scaleY: 0 },
          {
            scaleY: 1,
            ease: "none",
            scrollTrigger: {
              trigger: el,
              start: "top 85%",
              end: "bottom 60%",
              scrub: 0.5,
            },
          },
        );
      }
      const halo = el.querySelector("[data-halo]");
      if (halo)
        gsap.fromTo(
          halo,
          { yPercent: -10 },
          {
            yPercent: 10,
            ease: "none",
            scrollTrigger: {
              trigger: el,
              start: "top bottom",
              end: "bottom top",
              scrub: true,
            },
          },
        );
    },
    { scope: ref, dependencies: [reduced, rails] },
  );

  return (
    <chakra.section
      ref={ref}
      id={id}
      position="relative"
      // `clip`, not `hidden`: same paint, but it does not make the band a
      // scroll container, so `position: sticky` inside it still sticks.
      overflow="clip"
      bg={ink ? "ink" : "bg.surface"}
      color={ink ? "onInk" : "text.primary"}
      px="clamp(20px, 4vw, 48px)"
      py="clamp(88px, 10vw, 136px)"
      {...rest}
    >
      {glow && (
        <Box
          data-halo
          position="absolute"
          inset="-10% 0"
          pointerEvents="none"
          backgroundImage={glow}
        />
      )}
      {rails && (
        <Box
          aria-hidden
          position="absolute"
          inset="0"
          pointerEvents="none"
          display={{ base: "none", lg: "block" }}
        >
          <Box
            data-rule
            position="absolute"
            top="0"
            left="0"
            right="0"
            h="1px"
            bg={line}
          />
          <Box
            data-rails
            transformOrigin="50% 0%"
            position="absolute"
            top="0"
            bottom="0"
            left="50%"
            w={`calc(${maxW} + 48px)`}
            maxW="calc(100% - 32px)"
            transform="translateX(-50%)"
            borderLeft="1px solid"
            borderRight="1px solid"
            borderColor={line}
          />
        </Box>
      )}
      <Box position="relative" maxW={maxW} mx="auto">
        {children}
      </Box>
    </chakra.section>
  );
};
