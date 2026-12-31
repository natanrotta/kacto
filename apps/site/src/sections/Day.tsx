import { useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { CheckCheck } from "lucide-react";
import { useCopy } from "../content";
import { useMotion } from "../motion/gsap";
import { useMediaQuery } from "../hooks/useMediaQuery";
import morning from "../../../web/src/assets/auth/day.svg";
import noon from "../../../web/src/assets/auth/noon.svg";
import afternoon from "../../../web/src/assets/auth/afternoon.svg";
import dusk from "../../../web/src/assets/auth/dusk.svg";
import night from "../../../web/src/assets/auth/night.svg";
import sun from "../../../web/src/assets/auth/sun.svg";
import moon from "../../../web/src/assets/auth/moon.svg";
import horizon from "../../../web/src/assets/marketplace/horizon.svg";
import { PaperFlight } from "./PaperFlight";
import "../theme/day.css";

const moments = [
  { at: "09:12", sky: morning, scene: "light" },
  { at: "11:42", sky: noon, scene: "light" },
  { at: "15:30", sky: afternoon, scene: "light" },
  { at: "17:57", sky: dusk, scene: "dusk" },
  { at: "19:06", sky: night, scene: "dark" },
];

export function Day() {
  const { web: c } = useCopy();
  const section = useRef<HTMLElement>(null);
  const progress = useRef({ value: 0 });
  const frame = useRef<HTMLDivElement>(null);
  const [example, selectExample] = useState(0);
  const messages = example === 0 ? c.moments : c.support;
  const [index, setIndex] = useState(0);
  const reduced = useReducedMotion();
  const compact = useMediaQuery("(max-height: 570px)");
  const pinned = !reduced && !compact;
  const { at, scene } = moments[index];
  const [person, headline, detail] = messages[index];
  useMotion(
    ({ gsap }) => {
      const el = section.current,
        panel = frame.current;
      if (!pinned || !el || !panel) return;
      // Drive the art continuously. Only switch the copy when crossing a time stop.
      let previous = -1;
      const timeline = gsap.timeline({
        scrollTrigger: {
          trigger: el,
          start: () => "top " + getComputedStyle(panel).top,
          end: () => "+=" + (el.offsetHeight - panel.offsetHeight),
          scrub: 0.24,
          invalidateOnRefresh: true,
          onUpdate: ({ progress }) => {
            const next = Math.min(
              moments.length - 1,
              Math.floor(progress * moments.length),
            );
            if (previous !== next) {
              previous = next;
              setIndex(next);
            }
          },
        },
      });
      timeline
        .to(".cloudBank", { xPercent: 15, duration: 1, ease: "none" }, 0)
        .fromTo(
          progress.current,
          { value: 0 },
          { value: 1, duration: 1, ease: "none" },
          0,
        )
        .to(".land", { xPercent: -4, duration: 1, ease: "none" }, 0)
        .to(".orbit", { left: "68%", duration: 1, ease: "none" }, 0)
        .to(".orbit", { bottom: "34%", duration: 0.45, ease: "sine.out" }, 0)
        .to(".orbit", { bottom: "15%", duration: 0.32, ease: "sine.in" }, 0.45)
        .to(
          ".orbit",
          { bottom: "34%", duration: 0.23, ease: "sine.out" },
          0.77,
        );
    },
    { scope: section, dependencies: [pinned] },
  );
  function visit(i: number) {
    const el = section.current,
      panel = frame.current;
    if (!el || !panel || !pinned) {
      if (!reduced) progress.current.value = i / (moments.length - 1);
      setIndex(i);
      return;
    }
    const offset = parseFloat(getComputedStyle(panel).top);
    const start = window.scrollY + el.getBoundingClientRect().top - offset;
    window.scrollTo({
      top:
        start +
        ((el.offsetHeight - panel.offsetHeight) * (i + 0.5)) / moments.length,
      behavior: "instant",
    });
    setIndex(i);
  }
  return (
    <section id="dia" ref={section} className="day" aria-label={c.day}>
      <div className="dayFrame" ref={frame} data-scene={scene}>
        <div className="panorama" aria-hidden>
          {moments.map(({ sky }, i) => (
            <img
              alt=""
              key={sky}
              className="sky"
              src={sky}
              data-on={i === index}
            />
          ))}
          <div className="orbit">
            <img src={sun} alt="" />
            <img src={moon} alt="" />
          </div>
          <div className="land">
            {["light", "dusk", "dark"].map((id) => (
              <img
                key={id}
                src={horizon + "#entry-" + id}
                data-on={id === scene}
                alt=""
              />
            ))}
          </div>
          <Clouds />
          <PaperFlight progress={progress} />
        </div>
        <div className="dayStory">
          <h2>{c.dayTitle}</h2>
          <div className="dayCases" role="group" aria-label={c.dayTitle}>
            {c.dayCases.map((name, i) => (
              <button
                key={name}
                aria-pressed={example === i}
                onClick={() => selectExample(i)}
              >
                {name}
              </button>
            ))}
          </div>
          <div aria-live="polite" aria-atomic="true">
            <motion.div
              key={example + at}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.36 }}
            >
              <div className="thread">
                <span>
                  {person}
                  <time dateTime={at}>{at}</time>
                </span>
                <strong>{headline}</strong>
                <CheckCheck size={18} aria-hidden />
              </div>
              <p>{detail}</p>
            </motion.div>
          </div>
        </div>
        <div role="group" aria-label={c.day} className="dayHours">
          {moments.map(({ at }, i) => (
            <button
              key={at}
              onClick={() => visit(i)}
              aria-label={at + " · " + messages[i][1]}
              aria-pressed={index === i}
            >
              {at}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

// Static line art from the sign-in illustration, animated by the local scroll scene.
function Clouds() {
  return (
    <svg
      className="cloudBank"
      viewBox="0 0 1440 800"
      preserveAspectRatio="xMidYMid slice"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
    >
      <g>
        <path d="M-198 231h130m12 0h11m-163-10q19-29 46-24c14-41 83-41 93-1q29-9 44 25H-153M780 101h112m12 0h14m-115-9q12-21 32-17c13-31 58-28 69-2q19-5 32 19h-73" />
      </g>
      <g>
        <path d="M870 380h126m-154 0h18m8-10q13-18 31-15c14-33 66-32 78-3q24-6 37 18h-75m360-132h102m6 0h20m-165-11q16-21 40-19c12-37 79-44 96-2q32-6 44 21h-119" />
      </g>
    </svg>
  );
}
