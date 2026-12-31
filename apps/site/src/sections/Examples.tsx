import { useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ArrowUpRight, RotateCcw } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useMediaQuery } from "../hooks/useMediaQuery";
import { useMotion } from "../motion/gsap";
import { useCopy } from "../content";
import { Workflow } from "./Workflow";
import "../theme/examples.css";

type Explore = { explore: (index: number) => void };
export function Examples({ explore }: Explore) {
  const { web: c } = useCopy();
  const scene = useRef<HTMLElement>(null),
    panel = useRef<HTMLDivElement>(null),
    rail = useRef<HTMLDivElement>(null);
  const compact = useMediaQuery("(max-height: 665px)");
  const mobile = useMediaQuery("(max-width: 600px)");
  const reduced = useReducedMotion();
  const driven = !compact && !reduced;
  const [position, setPosition] = useState(0);
  useMotion(
    ({ gsap }) => {
      const el = scene.current!,
        row = rail.current!,
        frame = panel.current!;
      if (!driven) return;
      gsap.fromTo(
        row,
        { scrollLeft: 0 },
        {
          scrollLeft: () => row.scrollWidth - row.clientWidth,
          ease: "none",
          scrollTrigger: {
            trigger: el,
            start: () => "top " + getComputedStyle(frame).top,
            end: () => "+=" + (el.offsetHeight - frame.offsetHeight),
            invalidateOnRefresh: true,
            scrub: mobile ? 0.18 : 0.34,
            snap: mobile
              ? {
                  snapTo: 1 / (row.children.length - 1),
                  inertia: false,
                  directional: false,
                  delay: 0.2,
                  duration: { min: 0.14, max: 0.32 },
                }
              : undefined,
          },
        },
      );
    },
    { scope: scene, dependencies: [driven, mobile, c] },
  );
  function move(direction: number) {
    const row = rail.current!,
      el = scene.current!,
      frame = panel.current!;
    const delta =
      row.children[1].getBoundingClientRect().left -
      row.children[0].getBoundingClientRect().left;
    const max = row.scrollWidth - row.clientWidth;
    const left = mobile
      ? Math.round(row.scrollLeft / delta) * delta
      : row.scrollLeft;
    const target = Math.min(max, Math.max(0, left + direction * delta));
    if (driven && max > 0) {
      const y =
        el.getBoundingClientRect().top +
        window.scrollY -
        parseFloat(getComputedStyle(frame).top);
      window.scrollTo({
        top: y + (target / max) * (el.offsetHeight - frame.offsetHeight),
        behavior: "smooth",
      });
    } else
      row.scrollTo({ left: target, behavior: reduced ? "instant" : "smooth" });
  }
  return (
    <section
      className="cases"
      data-driven={driven}
      ref={scene}
      aria-label={c.scenes}
      id="rotina"
    >
      <div ref={panel} className="caseFrame">
        <div className="caseHeading">
          <h2>{c.scenes}</h2>
          <div>
            <button
              aria-label={c.prev}
              onClick={() => move(-1)}
              disabled={position < 0.001}
            >
              <ArrowLeft />
            </button>
            <button
              aria-label={c.next}
              onClick={() => move(1)}
              disabled={position > 0.999}
            >
              <ArrowRight />
            </button>
          </div>
        </div>
        <motion.div
          className="rail"
          ref={rail}
          onPanEnd={
            driven
              ? (_, { offset }) => {
                  if (Math.abs(offset.x) > Math.max(35, Math.abs(offset.y)))
                    move(offset.x < 0 ? 1 : -1);
                }
              : undefined
          }
          onScroll={({ currentTarget: row }) =>
            setPosition(
              row.scrollLeft / Math.max(1, row.scrollWidth - row.clientWidth),
            )
          }
        >
          {c.stories.map(([title], index) => (
            <Example key={title} index={index} explore={explore} />
          ))}
        </motion.div>
        <div className="railBar" aria-hidden>
          <span style={{ left: position * 75 + "%" }} />
        </div>
      </div>
    </section>
  );
}

function Example({ index, explore }: { index: number } & Explore) {
  const { web: c } = useCopy();
  const [step, change] = useState(0);
  const [title, description] = c.stories[index];
  const action = step === 2 ? c.restart : c.steps[2 * index + step];
  return (
    <article className="example">
      <motion.div
        className="mini"
        data-example={index}
        data-step={step}
        initial="outside"
        whileInView="inside"
        viewport={{ amount: 0.32 }}
        role="group"
        aria-label={c.simulate + " · " + title}
      >
        <div className="miniBackdrop" aria-hidden />
        <motion.div
          className="simulation"
          variants={{
            outside: { opacity: 0.4, rotateY: -9, y: 24 },
            inside: { opacity: 1, rotateY: 0, y: 0 },
          }}
          transition={{ type: "spring", damping: 20, stiffness: 110 }}
        >
          <Workflow index={index} step={step} />
        </motion.div>
        <button
          className="advance"
          onClick={() => change((step + 1) % 3)}
          aria-label={action}
        >
          {step === 2 ? (
            <RotateCcw size={17} />
          ) : (
            <>
              {action}
              <ArrowRight size={15} />
            </>
          )}
        </button>
      </motion.div>
      <div className="caseText">
        <h3>{title}</h3>
        <p>{description}</p>
        <button className="lineLink" onClick={() => explore(index)}>
          {c.names[index]}
          <ArrowUpRight size={16} />
        </button>
      </div>
    </article>
  );
}
