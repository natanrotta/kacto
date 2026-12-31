import { useEffect, useRef, useState } from "react";
import {
  useReducedMotion,
  useDragControls,
  motion,
  useMotionValueEvent,
  useScroll,
  useSpring,
} from "motion/react";
import { Dialog, Portal, Menu as Dropdown } from "@chakra-ui/react";
import pt from "../../../web/src/assets/flags/pt-BR.svg";
import en from "../../../web/src/assets/flags/en.svg";
import es from "../../../web/src/assets/flags/es.svg";
import sun from "../../../web/src/assets/auth/sun.svg";
import horizon from "../../../web/src/assets/marketplace/horizon.svg";
import { useMediaQuery } from "../hooks/useMediaQuery";
import "../theme/mobile.css";
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronRight,
  PanelsTopLeft,
  Orbit,
  MessagesSquare,
  UserRound,
  CircleHelp,
  Menu,
  X,
} from "lucide-react";
import { Brand } from "./Brand";
import { leadTrigger, type OpenWaitlist } from "./lead";
import { useCopy, type Language } from "../content";

type Change = { onLanguage: (lang: Language) => void };
const options = [
  { id: "pt", name: "Português", flag: pt },
  { id: "en", name: "English", flag: en },
  { id: "es", name: "Español", flag: es },
] as const;
function Languages({ onLanguage }: Change) {
  const { web: c, language } = useCopy();
  const selected = options.find((o) => o.id === language)!;
  return (
    <Dropdown.Root
      positioning={{ placement: "bottom-end", gutter: 8 }}
      lazyMount
      unmountOnExit
    >
      <Dropdown.Trigger
        className="languages"
        aria-label={c.language + " · " + selected.name}
      >
        <img src={selected.flag} alt="" />
        {selected.name}
        <ChevronDown size={14} />
      </Dropdown.Trigger>
      <Dropdown.Positioner>
        <Dropdown.Content className="languageOptions">
          {options.map(({ id, name, flag }) => (
            <Dropdown.Item key={id} value={id} onSelect={() => onLanguage(id)}>
              <img src={flag} alt="" />
              {name}
              {language === id && <Check size={16} />}
            </Dropdown.Item>
          ))}
        </Dropdown.Content>
      </Dropdown.Positioner>
    </Dropdown.Root>
  );
}
export function Navigation({
  onLanguage,
  open,
}: Change & { open: OpenWaitlist }) {
  const { web: c, nav } = useCopy();
  const [expanded, setExpanded] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const desktop = useMediaQuery("(min-width:1041px)");
  const reduced = useReducedMotion();
  const dragControls = useDragControls();
  const [current, setCurrent] = useState("inicio");
  const icons = [PanelsTopLeft, Orbit, MessagesSquare, UserRound, CircleHelp];

  const { scrollY, scrollYProgress } = useScroll();
  const progress = useSpring(scrollYProgress, { damping: 32, stiffness: 245 });
  const [scrolled, setScrolled] = useState(window.scrollY > 54);
  useMotionValueEvent(scrollY, "change", (v) => setScrolled(v > 54));
  useEffect(() => {
    if (desktop) setExpanded(false);
  }, [desktop]);
  useEffect(() => {
    const items = document.querySelectorAll<HTMLElement>("main section[id]");
    let observer: IntersectionObserver;
    function observe() {
      observer?.disconnect();
      observer = new IntersectionObserver(
        (entries) => {
          for (const item of entries)
            if (item.isIntersecting) setCurrent(item.target.id);
        },
        {
          rootMargin: `-${window.innerHeight * 0.2}px 0px -${window.innerHeight * 0.56}px 0px`,
        },
      );
      items.forEach((item) => observer.observe(item));
    }
    observe();
    window.addEventListener("resize", observe);
    return () => {
      window.removeEventListener("resize", observe);
      observer.disconnect();
    };
  }, []);
  const links = [
    ["produto", c.product],
    ["dia", c.day],
    ["implementacao", nav.implementation],
    ["natan", c.about],
    ["duvidas", nav.faq],
  ];
  const navItems = links.map(([key, title]) => (
    <a href={"#" + key} key={key} onClick={() => setExpanded(false)}>
      {title}
      <ArrowUpRight size={18} />
    </a>
  ));
  return (
    <header className={"mast " + (scrolled ? "solid" : "")}>
      <div className="navInner">
        <Brand reversed={!scrolled} />
        <nav aria-label={nav.main}>{navItems}</nav>
        <div className="tools">
          <Languages onLanguage={onLanguage} />
          <a
            className="contactBtn"
            href="#lista"
            onClick={leadTrigger(open, "header")}
          >
            {c.cta}
            <ArrowUpRight size={16} />
          </a>
          <button
            className="mobileMenu"
            aria-haspopup="dialog"
            aria-expanded={expanded}
            aria-label={expanded ? c.close : c.menu}
            ref={toggle}
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? <X /> : <Menu />}
          </button>
        </div>
      </div>
      <Dialog.Root
        open={expanded}
        onOpenChange={({ open }) => setExpanded(open)}
        placement="bottom"
        motionPreset={reduced ? "none" : "slide-in-bottom"}
        lazyMount
        unmountOnExit
        finalFocusEl={() => toggle.current}
        initialFocusEl={() => document.getElementById("close-navigation")}
      >
        <Portal>
          <Dialog.Backdrop bg="#05140eb0" backdropFilter="blur(7px)" />
          <Dialog.Positioner
            px="10px"
            pb="max(10px, env(safe-area-inset-bottom))"
          >
            <Dialog.Content
              background="transparent"
              boxShadow="none"
              m="0"
              maxW="480px"
            >
              <motion.div
                className="phoneMenu"
                drag="y"
                dragControls={dragControls}
                dragListener={false}
                dragConstraints={{ top: 0, bottom: 0 }}
                dragElastic={{ top: 0.025, bottom: 0.56 }}
                dragMomentum={false}
                onDragEnd={(_, info) => {
                  if (info.offset.y > 80 || info.velocity.y > 500)
                    setExpanded(false);
                }}
              >
                <div
                  className="phoneMenuHero"
                  onPointerDown={(event) => {
                    if (!(event.target as Element).closest("button"))
                      dragControls.start(event);
                  }}
                >
                  <img
                    className="menuLand"
                    src={horizon + "#entry-light"}
                    alt=""
                  />
                  <img className="menuSun" src={sun} alt="" />
                  <Dialog.Title>{c.menu}</Dialog.Title>
                  <Dialog.CloseTrigger asChild>
                    <button id="close-navigation" aria-label={c.close}>
                      <X size={20} />
                    </button>
                  </Dialog.CloseTrigger>
                </div>
                <nav className="sheetLinks" aria-label={nav.mobile}>
                  {links.map(([id, title], i) => {
                    const Icon = icons[i];
                    const here =
                      current === id ||
                      (id === "produto" && current === "rotina");
                    return (
                      <motion.a
                        key={id}
                        href={"#" + id}
                        aria-current={here ? "location" : undefined}
                        initial={reduced ? false : { opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{
                          delay: reduced ? 0 : 0.048 * i,
                          duration: 0.22,
                        }}
                        whileTap={{ scale: 0.97 }}
                        onClick={(e) => {
                          if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)
                            return;
                          e.preventDefault();
                          setExpanded(false);
                          if (window.location.hash !== "#" + id) {
                            window.history.pushState(
                              window.history.state,
                              "",
                              "#" + id,
                            );
                          }
                          requestAnimationFrame(() =>
                            document.getElementById(id)?.scrollIntoView({
                              behavior: reduced ? "instant" : "smooth",
                            }),
                          );
                        }}
                      >
                        <span className="sheetIcon">
                          <Icon size={20} strokeWidth={1.8} />
                        </span>
                        {title}
                        <ChevronRight size={17} />
                      </motion.a>
                    );
                  })}
                  <motion.a
                    className="sheetAction"
                    href="#lista"
                    whileTap={{ scale: 0.96 }}
                    onClick={(e) => {
                      if (
                        !toggle.current ||
                        e.metaKey ||
                        e.ctrlKey ||
                        e.shiftKey ||
                        e.altKey
                      )
                        return;
                      e.preventDefault();
                      const opener = toggle.current;
                      setExpanded(false);
                      open("mobile-bar", opener);
                    }}
                  >
                    {c.apply}
                    <ArrowUpRight size={18} />
                  </motion.a>
                </nav>
              </motion.div>
            </Dialog.Content>
          </Dialog.Positioner>
        </Portal>
      </Dialog.Root>
      <motion.div
        aria-hidden
        className="reading"
        style={{ scaleX: progress }}
      />
    </header>
  );
}
