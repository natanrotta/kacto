import { useRef } from "react";
import { Box, type BoxProps } from "@chakra-ui/react";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { useMotion } from "./gsap";

type FxProps = BoxProps & {
  /** The reveal waits `delay × 80ms`. */
  delay?: number;
};

export const Fx = ({ delay = 0, children, ...rest }: FxProps) => {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = usePrefersReducedMotion();

  useMotion(
    ({ gsap }, { late }) => {
      if (reduced || !ref.current) return;
      // GSAP arrived after the first paint: a block already on screen stays
      // put rather than vanishing to replay its entrance.
      if (
        late &&
        ref.current.getBoundingClientRect().top < window.innerHeight * 0.88
      )
        return;
      gsap.from(ref.current, {
        y: 28,
        opacity: 0,
        filter: "blur(6px)",
        duration: 1.1,
        delay: delay * 0.08,
        ease: "expo.out",
        // A lingering `filter`/`transform` makes a new stacking context and
        // blurs subpixel text; drop both once the reveal is done.
        clearProps: "filter,transform",
        scrollTrigger: { trigger: ref.current, start: "top 88%", once: true },
      });
    },
    { dependencies: [reduced, delay] },
  );

  return (
    <Box ref={ref} {...rest}>
      {children}
    </Box>
  );
};
