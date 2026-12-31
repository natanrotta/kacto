import {
  ArrowRight,
  CalendarCheck,
  Check,
  CheckCheck,
  Clock3,
  ContactRound,
  History,
  KeyRound,
  MessageCircle,
  Send,
  ShieldCheck,
  Sparkles,
  Trophy,
  UserRoundCheck,
  UsersRound,
  Zap,
} from "lucide-react";
import { motion } from "motion/react";
import { useCopy } from "../content";

const reveal = { outside: { opacity: 0, y: 14 }, inside: { opacity: 1, y: 0 } };
const enter = { type: "spring", stiffness: 175, damping: 20 } as const;

// Local examples only. No customer data, permission changes or real messages.
export function Workflow({ index, step }: { index: number; step: number }) {
  const { web: c } = useCopy();
  const done = step === 2;
  const feedback = c.feedback;
  const sample = c.sample[index];
  const label = c.names[index];
  const note = c.covers[index][2];
  if (index === 0)
    return (
      <div className="threadDemo" aria-live="polite">
        <motion.div
          className="chatLine"
          variants={reveal}
          transition={{ ...enter, delay: 0.16 }}
        >
          <span className="initials">MD</span>
          <div>
            <strong>Marina Duarte</strong>
            <p>{sample}</p>
          </div>
          <time>17:57</time>
        </motion.div>
        <motion.div
          className="assignment"
          key={step}
          initial={{ x: 35, y: 6, opacity: 0.2 }}
          animate={{ x: 0, y: 0, opacity: 1 }}
          transition={enter}
        >
          {step === 0 ? (
            <>
              <MessageCircle />
              {feedback.inbox}
              <span className="typing">
                <i />
                <i />
                <i />
              </span>
            </>
          ) : (
            <>
              <span className="initials green">LL</span>
              <strong>{done ? feedback.assigned : "Laura Lima"}</strong>
              {done ? <CheckCheck /> : <UserRoundCheck />}
            </>
          )}
        </motion.div>
        {done && (
          <motion.div
            className="sentLine"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
          >
            {feedback.sent}
            <CheckCheck size={16} />
          </motion.div>
        )}
      </div>
    );
  if (index === 1)
    return (
      <div className="historyDemo" aria-live="polite">
        <div className="historyHead">
          <span className="initials">MD</span>
          <div>
            <strong>Marina Duarte</strong>
            <p>{sample}</p>
          </div>
          <History />
        </div>
        <div className="log">
          <motion.div variants={reveal} transition={{ ...enter, delay: 0.13 }}>
            <ContactRound />
            <span>{c.names[1]}</span>
            <time>09:12</time>
          </motion.div>
          <motion.div
            data-active={step === 1}
            variants={reveal}
            transition={{ ...enter, delay: 0.28 }}
          >
            <MessageCircle />
            <span>{step === 1 ? c.sample[0] : "WhatsApp"}</span>
            <time>11:42</time>
          </motion.div>
          <motion.div
            data-active={done}
            variants={reveal}
            transition={{ ...enter, delay: 0.45 }}
          >
            <CalendarCheck />
            <span>{done ? note : c.sample[2]}</span>
            <time>14:00</time>
          </motion.div>
        </div>
      </div>
    );
  if (index === 2)
    return (
      <div className="pipelineDemo" aria-live="polite">
        <div className="lanes">
          {[sample, feedback.proposal, feedback.won].map((name, i) => (
            <div key={name} data-active={step === i}>
              <span />
              <strong>{name}</strong>
              <div className="placeholderDeal" />
              <div className="placeholderDeal" />
            </div>
          ))}
        </div>
        <motion.div
          className="movingDeal"
          animate={{
            left: ["2%", "31%", "55%"][step],
            rotate: [-4, 3, 0][step],
            y: [6, -7, 1][step],
          }}
          transition={{ type: "spring", damping: 14, stiffness: 105 }}
        >
          <span className="initials">{done ? <Trophy /> : "MD"}</span>
          <strong>Marina Duarte</strong>
          <span>
            {done ? <Check /> : <Clock3 />}
            {[sample, feedback.proposal, feedback.won][step]}
          </span>
        </motion.div>
      </div>
    );
  if (index === 3)
    return (
      <div className="permissionDemo" aria-live="polite">
        <div className="accessHead">
          <span className="initials green">LL</span>
          <strong>Laura Lima</strong>
          <KeyRound />
        </div>
        <motion.div
          className="permission"
          variants={reveal}
          transition={{ ...enter, delay: 0.15 }}
        >
          <UsersRound />
          {step ? sample : label}
          <span data-enabled={step > 0} />
        </motion.div>
        <motion.div
          className="permission"
          variants={reveal}
          transition={{ ...enter, delay: 0.28 }}
        >
          <ShieldCheck />
          {done ? feedback.updated : feedback.edit}
          <span data-enabled={done} />
        </motion.div>
      </div>
    );
  if (index === 4)
    return (
      <div className="quickDemo" aria-live="polite">
        <div className="chatLine">
          <span className="initials">MD</span>
          <div>
            <strong>Marina Duarte</strong>
            <p>{c.sample[0]}</p>
          </div>
          <time>17:57</time>
        </div>
        {!step && (
          <motion.div
            className="shortcut"
            variants={reveal}
            transition={{ ...enter, delay: 0.34 }}
          >
            <Zap />
            {sample}
            <ArrowRight />
          </motion.div>
        )}
        <motion.div
          className="composer"
          key={step}
          initial={{ opacity: 0, scale: 0.92, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={enter}
        >
          {step ? feedback.reply : <span className="typedCode">{sample}</span>}
          {done ? <CheckCheck /> : <Send />}
        </motion.div>
      </div>
    );
  return (
    <div className="aiDemo" aria-live="polite">
      <div className="aiMark">
        <Sparkles />
      </div>
      <div className="answerDraft">
        <strong>{done ? feedback.approved : sample}</strong>
        <motion.p
          key={step}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
        >
          {[note, feedback.confirm, feedback.sent][step]}
        </motion.p>
        {done && (
          <motion.span
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={enter}
          >
            <CheckCheck />
          </motion.span>
        )}
      </div>
    </div>
  );
}
