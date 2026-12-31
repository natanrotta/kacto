import { useRef } from "react";
import { flushSync } from "react-dom";
import { Pause, Play } from "lucide-react";
import { motion } from "motion/react";
import { useCopy } from "../content";
import { film } from "../films";
import {
  Cover,
  FilmPlayer,
  type Playback,
  type FilmControls,
} from "../components/FilmPlayer";

type Topic = {
  index: number;
  select: (index: number) => void;
  playing: boolean;
};

export function Demo({
  index,
  select,
  playing,
  onPlaying,
  suspended,
}: Topic & Playback) {
  const { web: c, language } = useCopy();
  const player = useRef<FilmControls>(null);
  const topicButtons = useRef<Array<HTMLButtonElement | null>>([]);
  function watch(i: number) {
    // Keep play() inside the original click gesture, including on iOS.
    flushSync(() => select(i));
    player.current?.toggle();
  }
  return (
    <section
      className="showroom"
      id="produto"
      tabIndex={-1}
      aria-labelledby="tour-title"
    >
      <motion.h2
        id="tour-title"
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
      >
        {c.title}
      </motion.h2>
      <div className="showGrid">
        <div className="moduleList" role="group" aria-label={c.product}>
          {c.names.map((name, i) => {
            const { duration } = film(language, i);
            const active = index === i && playing;
            return (
              <div key={name}>
                {i === 3 && <div className="groupTitle">{c.group}</div>}
                {i === 6 && <div className="groupTitle">{c.useCases}</div>}
                <div className="module" data-active={i === index}>
                  <button
                    className="smallCover"
                    onClick={() => watch(i)}
                    aria-label={
                      (active ? c.pause : c.watch) +
                      " · " +
                      name +
                      " · " +
                      duration
                    }
                  >
                    <Cover index={i} small />
                    <span>
                      {active ? (
                        <Pause fill="currentColor" />
                      ) : (
                        <Play fill="currentColor" />
                      )}
                    </span>
                  </button>
                  <button
                    className="moduleName"
                    ref={(button) => {
                      topicButtons.current[i] = button;
                    }}
                    onKeyDown={(event) => {
                      const { key } = event;
                      const delta =
                        key === "ArrowRight" || key === "ArrowDown"
                          ? 1
                          : key === "ArrowLeft" || key === "ArrowUp"
                            ? -1
                            : 0;
                      if (!delta) return;
                      event.preventDefault();
                      const next =
                        (i + delta + c.names.length) % c.names.length;
                      select(next);
                      topicButtons.current[next]?.focus();
                    }}
                    onClick={() => select(i)}
                    aria-pressed={i === index}
                  >
                    {name}
                    <time>{duration}</time>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
        <div className="reel">
          <FilmPlayer
            index={index}
            key={index}
            ref={player}
            onPlaying={onPlaying}
            suspended={suspended}
          />
          <p key={c.summary[index]} aria-live="polite">
            {c.summary[index]}
          </p>
        </div>
      </div>
    </section>
  );
}
