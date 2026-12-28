import { useAuth } from "@/modules/auth";

/** An administrator who sees the contacts: they are the audience. */
export function useCanCreateCampaign(): boolean {
  const active = useAuth().user?.active;
  return active?.role === "ADMIN" && active.features.includes("CONTACTS");
}
