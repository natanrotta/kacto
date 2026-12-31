import { useState } from "react";
import { Plus } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useCopy } from "../content";
export function Faq() {
  const { web: c, faq } = useCopy();
  const [item, show] = useState<number | null>(0);
  return (
    <section className="faq" id="duvidas">
      <div>
        <span className="smallLabel">{c.questions}</span>
        <h2>{c.faqLead}</h2>
      </div>
      <div>
        {faq.map(({ q, a }, i) => (
          <div className="qa" key={q}>
            <h3>
              <button
                aria-expanded={i === item}
                onClick={() => show(i === item ? null : i)}
              >
                {q}
                <Plus size={19} />
              </button>
            </h3>
            <AnimatePresence initial={false}>
              {i === item && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                >
                  <p>{a}</p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        ))}
      </div>
    </section>
  );
}
