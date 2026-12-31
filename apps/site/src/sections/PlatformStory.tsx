import { motion } from "motion/react";
import { FilmPlayer, type Playback } from "../components/FilmPlayer";
import { useCopy } from "../content";

export function PlatformStory({ onPlaying, suspended }: Playback) {
  const { story } = useCopy();
  return (
    <section
      className="platformStory"
      id="plataforma"
      aria-labelledby="platform-title"
    >
      <div className="storyBody">
        <div>
          <span className="smallLabel">{story.label}</span>
          <h2 id="platform-title">{story.title}</h2>
        </div>
        <div className="storyCopy">
          <p>{story.problem}</p>
          <p>
            <strong>{story.solution}</strong>
          </p>
          <small>{story.costs}</small>
        </div>
      </div>
      <motion.div
        className="storyFilm"
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
      >
        <FilmPlayer
          index="platform"
          onPlaying={onPlaying}
          suspended={suspended}
        />
      </motion.div>
    </section>
  );
}
