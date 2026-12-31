import { useState } from "react";
import { motion } from "motion/react";
import { ArrowUpRight, Route, Network, UsersRound, Blocks } from "lucide-react";
import kactoIcon from "../../../web/public/kacto-icon.svg";
import { useCopy } from "../content";
import { leadTrigger, type OpenWaitlist } from "../components/lead";

const icons = [Network, UsersRound, Route, Blocks];
export function Implementation({ open }: { open: OpenWaitlist }) {
  const { web: c, implementation } = useCopy();
  const [step, pick] = useState(0);
  return (
    <>
      <div className="flower">
        <img src={kactoIcon} alt="" width={30} height={46} />
        <p>{c.bloom}</p>
      </div>
      <section className="process" id="implementacao">
        <div>
          <span className="smallLabel">{c.consult}</span>
          <h2>{c.owner}</h2>
          <p>{c.pain}</p>
          <a
            href="#lista"
            className="darkBtn"
            onClick={leadTrigger(open, "hero")}
          >
            {c.consultAction}
            <ArrowUpRight size={17} />
          </a>
        </div>
        <div className="processSteps">
          {implementation.map(({ title, text }, i) => {
            const Icon = icons[i];
            return (
              <div key={title} data-current={step === i}>
                <h3>
                  <button
                    onClick={() => pick(i)}
                    aria-expanded={step === i}
                    aria-disabled={step === i}
                    aria-controls={"step-" + i}
                  >
                    <Icon size={21} />
                    {title}
                    <span>0{i + 1}</span>
                  </button>
                </h3>
                <motion.div
                  id={"step-" + i}
                  aria-hidden={step !== i}
                  initial={false}
                  animate={{
                    height: step === i ? "auto" : 0,
                    opacity: step === i ? 1 : 0,
                  }}
                >
                  <p>{text}</p>
                </motion.div>
              </div>
            );
          })}
        </div>
      </section>
    </>
  );
}
