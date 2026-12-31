import { useCopy } from "../content";
import portrait from "../assets/natan-rotta.webp";
export function Founder() {
  const { web: c } = useCopy();
  return (
    <section className="founder" id="natan">
      <div className="portrait">
        <img
          loading="lazy"
          src={portrait}
          width="1086"
          height="1448"
          alt="Natan Rotta"
        />
      </div>
      <div className="bio">
        <h2>{c.why}</h2>
        <blockquote>
          “
          {c.quote
            .split(/==(.+?)==/g)
            .map((part, index) =>
              index % 2 === 1 ? <mark key={index}>{part}</mark> : part,
            )}
          ”
        </blockquote>
        <strong>Natan Rotta</strong>
        <span>{c.who}</span>
        <p>{c.bio}</p>
      </div>
    </section>
  );
}
