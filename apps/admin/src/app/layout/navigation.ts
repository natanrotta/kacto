import { ROUTE_PATHS } from "@/app/router/RoutePaths";
import { FiUsers, type IconType } from "@/design-system/foundations/icons";

export interface NavigationItem {
  id: string;
  /** Key under `admin:nav`. */
  label: "siteLeads";
  to: string;
  icon: IconType;
}

/** Every module of the panel, in the order of the rail. */
export const NAVIGATION: NavigationItem[] = [
  {
    id: "site-leads",
    label: "siteLeads",
    to: ROUTE_PATHS.siteLeads,
    icon: FiUsers,
  },
];
