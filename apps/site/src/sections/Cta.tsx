import { ArrowUp } from "lucide-react";
import { useCopy } from "../content";
import { ContactPanel } from "../components/ContactPanel";
import type { Registration } from "../components/LeadForm";
import { Brand } from "../components/Brand";
export function Cta(registration: Registration) {
  return (
    <section className="closing" id="lista">
      <ContactPanel source="cta" {...registration} />
    </section>
  );
}
export function Footer({ play }: { play: (i: number) => void }) {
  const { web: c, nav } = useCopy();
  return (
    <footer className="end">
      <div className="footerTop">
        <div>
          <Brand reversed />
          <p>{c.foot}</p>
        </div>
        <div>
          <strong>{c.product}</strong>
          {c.names.map((name, i) => (
            <button key={name} onClick={() => play(i)}>
              {name}
            </button>
          ))}
        </div>
        <div>
          <strong>Kacto</strong>
          <a href="#dia">{c.day}</a>
          <a href="#implementacao">{nav.implementation}</a>
          <a href="#natan">Natan Rotta</a>
          <a href="#duvidas">{c.questions}</a>
        </div>
        <a href="#inicio" className="up" aria-label={nav.top}>
          <ArrowUp />
        </a>
      </div>
      <div className="footerEnd">
        <span>© {new Date().getFullYear()} Kacto CRM</span>
        <span>{c.terms}</span>
      </div>
    </footer>
  );
}
