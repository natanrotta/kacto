import { Check } from "lucide-react";
import sky from "../../../web/src/assets/auth/afternoon.svg";
import sun from "../../../web/src/assets/auth/sun.svg";
import horizon from "../../../web/src/assets/marketplace/horizon.svg";
import logo from "../../../web/public/kacto-logo-light.svg";
import "../theme/contact.css";
import { useCopy } from "../content";
import { Dialog } from "@chakra-ui/react";
import type { SiteLeadSource } from "@kacto/shared-types";
import { LeadForm, type Registration } from "./LeadForm";
export function ContactPanel({
  source,
  dialog = false,
  ...registration
}: Registration & { source: SiteLeadSource; dialog?: boolean }) {
  const { form } = useCopy();
  const [headline, explanation, first, second, third, invitation] =
    form.meeting;
  const Title = dialog ? Dialog.Title : "h3";
  const Description = dialog ? Dialog.Description : "p";
  return (
    <div className="leadLayout">
      <div className="leadArtwork">
        <img src={sky} className="leadSky" alt="" />
        <img src={sun} className="leadSun" alt="" />
        <img src={horizon + "#entry-light"} className="leadLand" alt="" />
        <img src={logo} className="leadWordmark" alt="Kacto" />
        <h2>{headline}</h2>
        <p>{explanation}</p>
        <ul>
          {[first, second, third].map((point) => (
            <li key={point}>
              <Check size={16} />
              {point}
            </li>
          ))}
        </ul>
      </div>
      <div className="leadFields">
        <Title className="leadTitle">{form.title}</Title>
        {!registration.joined && (
          <Description className="leadInfo">{invitation}</Description>
        )}
        <LeadForm source={source} {...registration} />
      </div>
    </div>
  );
}
