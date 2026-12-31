import {
  LanguageContext,
  languageFromUrl,
  useCopy,
  type Language,
} from "./content";
import { useLayoutEffect, useState } from "react";
import { MotionConfig } from "motion/react";
import "./theme/landing.css";
import { refreshScroll } from "./motion/gsap";
import type { SiteLeadSource } from "@kacto/shared-types";
import icon from "../../web/public/kacto-icon.svg";
import { Founder } from "./sections/Founder";
import { Day } from "./sections/Day";
import { Examples } from "./sections/Examples";
import { Navigation } from "./components/Navigation";
import { LeadDialog } from "./components/LeadDialog";
import type { OpenWaitlist } from "./components/lead";
import { Cta, Footer } from "./sections/Cta";
import { Demo } from "./sections/Demo";
import { Faq } from "./sections/Faq";
import { Hero } from "./sections/Hero";
import { PlatformStory } from "./sections/PlatformStory";
import { Comparison } from "./sections/Comparison";
import { Implementation } from "./sections/Implementation";

export function App() {
  const [language, select] = useState(languageFromUrl);
  useLayoutEffect(() => {
    const onHistory = () => select(languageFromUrl());
    window.addEventListener("popstate", onHistory);
    return () => window.removeEventListener("popstate", onHistory);
  }, []);
  function changeLanguage(next: Language) {
    const url = new URL(window.location.href);
    url.searchParams.set("lang", next);
    window.history.replaceState(window.history.state, "", url);
    select(next);
  }
  return (
    <LanguageContext.Provider value={language}>
      <Landing onLanguage={changeLanguage} />
    </LanguageContext.Provider>
  );
}
function Landing({ onLanguage }: { onLanguage: (language: Language) => void }) {
  const { language, slogan, hero } = useCopy();
  useLayoutEffect(() => {
    document.documentElement.lang = language === "pt" ? "pt-BR" : language;
    document.title = slogan;
    document
      .querySelector('meta[name="description"]')
      ?.setAttribute("content", hero.lede);
    document
      .querySelector('meta[property="og:title"]')
      ?.setAttribute("content", slogan);
    document
      .querySelector('meta[property="og:description"]')
      ?.setAttribute("content", hero.lede);
    document
      .querySelector('meta[property="og:locale"]')
      ?.setAttribute(
        "content",
        { pt: "pt_BR", en: "en_US", es: "es_ES" }[language],
      );
    refreshScroll();
  }, [language, slogan, hero]);
  // The browser may look for the fragment before React mounts the sections.
  useLayoutEffect(() => {
    const id = window.location.hash.slice(1);
    if (!id) return;
    const section = document.getElementById(id);
    if (section?.matches("main section, #inicio")) {
      section.scrollIntoView({ behavior: "instant" });
    }
  }, []);

  const [joined, setJoined] = useState(false);
  const [dialog, setDialog] = useState<{
    open: boolean;
    source: SiteLeadSource;
    opener: HTMLElement | null;
  }>({ open: false, source: "hero", opener: null });
  const open: OpenWaitlist = (source, opener) =>
    setDialog({ open: true, source, opener });
  const registration = { joined, onJoined: () => setJoined(true) };

  const [topic, choose] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [storyPlaying, setStoryPlaying] = useState(false);
  function explore(index: number) {
    choose(index);
    const gallery = document.getElementById("produto");
    gallery?.focus({ preventScroll: true });
    gallery?.scrollIntoView();
  }
  return (
    <MotionConfig reducedMotion="user">
      <link rel="icon" type="image/svg+xml" href={icon} />
      <Navigation onLanguage={onLanguage} open={open} />
      <main className="landing">
        <Hero
          select={choose}
          suspended={playing || storyPlaying || dialog.open}
        />
        <PlatformStory
          onPlaying={setStoryPlaying}
          suspended={dialog.open || playing}
        />
        <Comparison />
        <Demo
          index={topic}
          select={choose}
          playing={playing}
          onPlaying={setPlaying}
          suspended={dialog.open || storyPlaying}
        />
        <Examples explore={explore} />
        <Day />
        <Implementation open={open} />
        <Founder />
        <Faq />
        <Cta {...registration} />
      </main>
      <Footer play={explore} />
      <LeadDialog
        {...dialog}
        {...registration}
        close={() => setDialog({ ...dialog, open: false })}
      />
    </MotionConfig>
  );
}
