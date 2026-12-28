import { useContactsPageController } from "../hooks/useContactsPageController";
import { ContactsHeader } from "../components/ContactsHeader";
import { ContactsListPanel } from "../components/ContactsListPanel";
import { ContactsSelection } from "../components/ContactsSelection";
import { ContactsDialogs } from "../components/ContactsDialogs";

export function ContactsPage() {
  const view = useContactsPageController();
  return (
    <>
      <ContactsHeader {...view} />
      <ContactsListPanel {...view} />
      <ContactsSelection {...view} />
      <ContactsDialogs {...view} />
    </>
  );
}
