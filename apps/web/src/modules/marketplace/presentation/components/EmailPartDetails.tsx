import { useTranslation } from "react-i18next";
import type { MarketplacePart } from "@/modules/marketplace/domain/entities/MarketplaceModel";
import { EmailPartBody } from "./EmailPartBody";
import { PartDetails } from "./PartDetails";

interface EmailPartDetailsProps {
  part: Extract<MarketplacePart, { type: "email" }>;
}

/** Under an e-mail of a series: its day and format, and the e-mail itself
 *  when the user asks to see it. */
export function EmailPartDetails({ part }: EmailPartDetailsProps) {
  const { t } = useTranslation("marketplace");
  const { day, format, body, label } = part;
  return (
    <PartDetails
      of="emails"
      name={label}
      note={[
        day === undefined
          ? null
          : t(day === 0 ? "emails.start" : "emails.day", { day }),
        t(`emails.shapes.${format}`),
      ]
        .filter(Boolean)
        .join(" · ")}
    >
      {body ? <EmailPartBody part={part} /> : null}
    </PartDetails>
  );
}
