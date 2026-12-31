import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import { flushSync } from "react-dom";
import {
  MessageCircle,
  ContactRound,
  ChartNoAxesCombined,
  SlidersHorizontal,
  MessagesSquare,
  BrainCircuit,
  Bot,
  Mail,
  Store,
  Import,
  Webhook,
  Play,
  Pause,
  RefreshCw,
} from "lucide-react";
import { motion } from "motion/react";
import { useCopy } from "../content";
import { film } from "../films";
import logo from "../../../web/public/kacto-logo.svg";
import "../theme/gallery.css";

const icons = [
  MessageCircle,
  ContactRound,
  ChartNoAxesCombined,
  SlidersHorizontal,
  MessagesSquare,
  BrainCircuit,
  Bot,
  Mail,
  Store,
  Import,
  Webhook,
];
type Playback = { onPlaying: (active: boolean) => void; suspended: boolean };
type Topic = { index: number; select: (index: number) => void };

function Cover({
  index,
  small = false,
  failed = false,
}: {
  index: number;
  small?: boolean;
  failed?: boolean;
}) {
  const { web: c, language } = useCopy();
  const { poster, duration } = film(language, index);
  const [title, name, detail] = c.covers[index];
  const Icon = icons[index];
  return (
    <span className="cover" data-for={index} aria-hidden>
      <span className="orbital" />
      <img className="coverLogo" alt="" src={logo} />
      <span className="coverText">
        <small>{c.names[index]}</small>
        {title}
      </span>
      <img
        alt=""
        src={poster}
        loading={small ? "lazy" : "eager"}
        className="coverScreen"
      />
      <span className="coverTile">
        <Icon />
        <span>
          {name}
          <small>{detail}</small>
        </span>
      </span>
      {!small && (
        <span className="coverPlay">
          {failed ? <RefreshCw /> : <Play fill="currentColor" />}
          {failed ? c.retry : c.watch} · <time>{duration}</time>
        </span>
      )}
    </span>
  );
}

export function Demo({
  index,
  select,
  onPlaying,
  suspended,
}: Topic & Playback) {
  const { web: c, language } = useCopy();
  const video = useRef<HTMLVideoElement>(null);
  const [playing, playingNow] = useState(false);
  const topicButtons = useRef<Array<HTMLButtonElement | null>>([]);
  function watch(i: number) {
    // Keep play() inside the original click gesture, including on iOS.
    flushSync(() => select(i));
    const el = video.current!;
    if (!el.paused) {
      el.pause();
      return;
    }
    el.scrollIntoView({ block: "nearest", behavior: "instant" });
    if (el.error) el.load();
    void el.play().catch(() => {
      if (video.current === el && el.paused) playingNow(false);
    });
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
          <Player
            index={index}
            key={index}
            video={video}
            onPlaying={onPlaying}
            playingNow={playingNow}
            watch={() => watch(index)}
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
type PlayerProps = Playback & {
  index: number;
  watch: () => void;
  video: RefObject<HTMLVideoElement | null>;
  playingNow: (playing: boolean) => void;
};

function Player({
  index,
  onPlaying,
  suspended,
  video,
  playingNow,
  watch,
}: PlayerProps) {
  const { web: c, language } = useCopy();
  const { src } = film(language, index);
  const [started, start] = useState(false),
    [failed, fail] = useState(false);
  const resume = useRef(false);
  useLayoutEffect(() => {
    const el = video.current!;
    fail(false);
    start(false);
    if (resume.current) void el.play().catch(() => start(false));
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) el.pause();
    });
    observer.observe(el);
    return () => {
      resume.current = !el.paused;
      observer.disconnect();
      el.pause();
      onPlaying(false);
      playingNow(false);
    };
  }, [video, onPlaying, playingNow, language]);
  useEffect(() => {
    if (suspended) video.current?.pause();
  }, [suspended, video]);
  function status(active: boolean) {
    onPlaying(active);
    playingNow(active);
  }
  return (
    <div className="player">
      <video
        ref={video}
        key={language}
        preload="none"
        aria-label={c.names[index]}
        src={src}
        controls={started && !failed}
        playsInline
        onPlaying={() => start(true)}
        onPlay={() => {
          fail(false);
          status(true);
        }}
        onPause={() => status(false)}
        onEnded={() => {
          start(false);
          status(false);
        }}
        onError={() => {
          fail(true);
          status(false);
        }}
      />
      {(!started || failed) && (
        <button
          className="watch"
          onClick={watch}
          aria-label={(failed ? c.retry : c.watch) + " · " + c.names[index]}
        >
          <Cover index={index} failed={failed} />
        </button>
      )}
      {failed && <span role="alert">{c.failed}</span>}
    </div>
  );
}
