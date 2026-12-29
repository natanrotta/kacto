import {
  Children,
  isValidElement,
  useRef,
  type ElementType,
  type ReactNode,
} from "react";
import { chakra, type HTMLChakraProps } from "@chakra-ui/react";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { useMotion } from "./gsap";

type RevealTextProps = Omit<HTMLChakraProps<"h2">, "as" | "children"> & {
  as?: ElementType;
  children: ReactNode;
  /** Seconds before the first word moves. */
  delay?: number;
};

/** Splits string children into word units; any element is one unit. */
const toUnits = (children: ReactNode): ReactNode[] => {
  const units: ReactNode[] = [];
  Children.forEach(children, (child) => {
    if (typeof child === "string" || typeof child === "number") {
      String(child)
        .split(/(\s+)/)
        .forEach((part) => {
          if (part.trim()) units.push(part);
          else if (part) units.push(" ");
        });
    } else if (isValidElement(child)) units.push(child);
  });
  return units;
};

/**
 * A headline that rises into place word by word as it scrolls in: each word
 * lifts out of a soft blur, 45ms after the one before it, once. The text is
 * real text in the HTML (read by screen readers whole);
 * only the paint is staggered.
 */
export const RevealText = ({
  as = "h2",
  children,
  delay = 0,
  ...rest
}: RevealTextProps) => {
  const ref = useRef<HTMLHeadingElement>(null);
  const reduced = usePrefersReducedMotion();

  useMotion(
    ({ gsap }, { late }) => {
      const el = ref.current;
      if (reduced || !el) return;
      if (late && el.getBoundingClientRect().top < window.innerHeight * 0.9)
        return;
      gsap.from(el.querySelectorAll("[data-word]"), {
        yPercent: 55,
        opacity: 0,
        filter: "blur(8px)",
        duration: 1,
        delay,
        ease: "expo.out",
        stagger: 0.045,
        clearProps: "filter,transform",
        scrollTrigger: { trigger: el, start: "top 88%", once: true },
      });
    },
    { scope: ref, dependencies: [reduced, delay] },
  );

  return (
    <chakra.h2 as={as} ref={ref} {...rest}>
      {toUnits(children).map((unit, i) =>
        unit === " " ? (
          " "
        ) : (
          <chakra.span key={i} data-word display="inline-block">
            {unit}
          </chakra.span>
        ),
      )}
    </chakra.h2>
  );
};
