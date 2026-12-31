import { useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import {
  ArrowUpRight,
  CheckCheck,
  FileText,
  Mail,
  MessageCircle,
  MousePointer2,
  Phone,
  RotateCcw,
  Sheet,
  Trophy,
} from "lucide-react";
import { useCopy } from "../content";
import scattered from "../assets/operacao-dispersa.webp";
import organized from "../assets/operacao-kacto.webp";
import "../theme/comparison.css";

const tools = [Sheet, Mail, Phone, FileText];
const appear = {
  rest: { opacity: 0, y: 14, scale: 0.94 },
  shown: { opacity: 1, y: 0, scale: 1 },
};
const view = { once: true, amount: 0.28 };

export function Comparison() {
  const { comparison: c } = useCopy();
  const reduced = useReducedMotion();
  return (
    <section
      className="comparison"
      id="comparativo"
      aria-labelledby="search-proposal find-proposal"
    >
      <article>
        <h2 id="search-proposal">{c.question}</h2>
        <p>{c.before}</p>
        <motion.div
          className="comparisonScene"
          initial={reduced ? false : "rest"}
          whileInView="shown"
          viewport={view}
          aria-hidden="true"
        >
          <img
            src={scattered}
            width={1536}
            height={1024}
            loading="lazy"
            alt=""
          />
          {c.notes.map((note, i) => (
            <motion.div
              key={i}
              className="paperNote"
              variants={appear}
              transition={{
                type: "spring",
                stiffness: 240,
                damping: 20,
                delay: i * 0.13,
              }}
            >
              {note}
            </motion.div>
          ))}
          {tools.map((Icon, i) => (
            <motion.div
              key={i}
              className="paperNote toolNote"
              variants={appear}
              transition={{ delay: 0.12 + i * 0.09 }}
            >
              <Icon strokeWidth={2.2} />
            </motion.div>
          ))}
        </motion.div>
      </article>
      <article>
        <h2 id="find-proposal">
          {c.answer}{" "}
          <motion.span
            className="selectedCopy"
            initial={reduced ? false : { backgroundSize: "0% 100%" }}
            whileInView={{ backgroundSize: "100% 100%" }}
            viewport={view}
            transition={{ duration: 0.58, delay: 0.18 }}
          >
            {c.highlight}
            <motion.span
              aria-hidden="true"
              initial={reduced ? false : { left: "0%", opacity: 0 }}
              whileInView={{ left: "100%", opacity: 1 }}
              viewport={view}
              transition={{ duration: 0.58, delay: 0.18 }}
            >
              <MousePointer2 fill="currentColor" strokeWidth={1.5} />
            </motion.span>
          </motion.span>
        </h2>
        <p>{c.after}</p>
        <div className="comparisonScene">
          <img
            src={organized}
            width={1536}
            height={1024}
            loading="lazy"
            alt=""
          />
          <DealPreview />
        </div>
      </article>
    </section>
  );
}

// This example never writes to a pipeline or contacts the customer.
function DealPreview() {
  const { comparison: c, web } = useCopy();
  const [won, setWon] = useState(false);
  const reduced = useReducedMotion();
  return (
    <motion.div
      className="dealPreview"
      data-won={won}
      role="group"
      aria-label={web.simulate + " · " + c.project}
      initial={reduced ? false : "rest"}
      whileInView="shown"
      viewport={view}
      variants={appear}
      transition={{ delay: 0.15, duration: 0.35 }}
    >
      <div className="dealContact">
        <span className="initials green">MD</span>
        <div>
          <strong>Marina Duarte</strong>
          <p>{c.project}</p>
        </div>
      </div>
      <div className="dealEvents" aria-live="polite" aria-atomic="true">
        {won ? (
          <motion.div
            key="won"
            className="dealResult"
            inherit={false}
            initial={reduced ? false : { scale: 0.86, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: "spring", damping: 22, stiffness: 270 }}
          >
            <Trophy aria-hidden="true" />
            <strong>{c.won}</strong>
            <p>{c.result}</p>
          </motion.div>
        ) : (
          <>
            <motion.div
              className="dealEvent"
              initial={reduced ? false : "rest"}
              whileInView="shown"
              viewport={view}
              variants={appear}
              transition={{ delay: 0.26 }}
            >
              <FileText aria-hidden="true" />
              <div>
                <small>{c.proposal}</small>
                <strong>{c.file}</strong>
              </div>
              <CheckCheck aria-hidden="true" />
            </motion.div>
            <motion.div
              className="dealEvent"
              initial={reduced ? false : "rest"}
              whileInView="shown"
              viewport={view}
              variants={appear}
              transition={{ delay: 0.4 }}
            >
              <MessageCircle aria-hidden="true" />
              <div>
                <small>WhatsApp</small>
                <strong>{c.reply}</strong>
              </div>
            </motion.div>
          </>
        )}
      </div>
      <button type="button" onClick={() => setWon(!won)}>
        {won ? web.restart : c.action}
        {won ? (
          <RotateCcw aria-hidden="true" />
        ) : (
          <ArrowUpRight aria-hidden="true" />
        )}
      </button>
    </motion.div>
  );
}
