import { matchPath } from "react-router-dom";
import {
  type AccountSeatDTO,
  canUseMarketplaceKind,
  MARKETPLACE_KINDS,
} from "@kacto/shared-types";
import {
  FiHome,
  FiCalendar,
  FiSettings,
  FiKanban,
  FiLayers,
  FiMail,
  FiMessageCircle,
  FiSparkles,
  FiStore,
  FiUsers,
} from "@/design-system/foundations/icons";
import type { IconType } from "@/design-system/foundations/icons";
import { ROUTE_PATHS } from "@/app/router/RoutePaths";

export interface NavigationItem {
  id:
    | "home"
    | "inbox"
    | "contacts"
    | "calendar"
    | "pipeline"
    | "emailMarketing"
    | "settings"
    | "aiActions"
    | "marketplace"
    | "styleguide";
  labelKey: string;
  to: string;
  icon: IconType;
  badge?: string;
}

/** Unread conversations or pending AI actions. */
export type NavigationCounts = Partial<Record<NavigationItem["id"], number>>;

/** The rail and bottom navigation share these links. */
export const navigationItems: NavigationItem[] = [
  {
    id: "home",
    labelKey: "nav.home",
    to: ROUTE_PATHS.home,
    icon: FiHome,
  },
  {
    id: "inbox",
    labelKey: "nav.inbox",
    to: ROUTE_PATHS.inbox,
    icon: FiMessageCircle,
  },
  {
    id: "contacts",
    labelKey: "nav.contacts",
    to: ROUTE_PATHS.contacts,
    icon: FiUsers,
  },
  {
    id: "pipeline",
    labelKey: "nav.pipeline",
    to: ROUTE_PATHS.pipelineBoard,
    icon: FiKanban,
  },
  {
    id: "calendar",
    labelKey: "nav.calendar",
    to: ROUTE_PATHS.calendar,
    icon: FiCalendar,
  },
  {
    id: "emailMarketing",
    labelKey: "nav.emailMarketing",
    to: ROUTE_PATHS.emailMarketing,
    icon: FiMail,
  },
  {
    id: "aiActions",
    labelKey: "nav.aiActions",
    to: ROUTE_PATHS.aiActions,
    icon: FiSparkles,
  },
  {
    id: "settings",
    labelKey: "nav.settings",
    to: ROUTE_PATHS.settings,
    icon: FiSettings,
  },
  {
    id: "marketplace",
    labelKey: "nav.marketplace",
    to: ROUTE_PATHS.marketplace,
    icon: FiStore,
  },
];

// The guide lives behind the authenticated layout, outside account modules.
if (import.meta.env.DEV && import.meta.env.MODE !== "test") {
  navigationItems.push({
    id: "styleguide",
    labelKey: "nav.styleguide",
    to: ROUTE_PATHS.styleguide,
    icon: FiLayers,
    badge: "DEV",
  });
}

/** The original device and message template URLs still open their settings section. */
export function accountModuleFor(pathname: string) {
  if (matchPath({ path: ROUTE_PATHS.devices, end: false }, pathname))
    return "DEVICES";
  if (matchPath(ROUTE_PATHS.templates, pathname)) return "TEMPLATES";
  return undefined;
}

/** Device details and message templates belong to Settings in both navigation bars. */
export function activeNavigationIndex(
  pathname: string,
  items = navigationItems,
): number {
  const path = accountModuleFor(pathname) ? ROUTE_PATHS.settings : pathname;
  return items.findIndex(
    ({ to }) =>
      matchPath({ path: to, end: to === ROUTE_PATHS.home }, path) !== null,
  );
}

const required = {
  inbox: "INBOX",
  contacts: "CONTACTS",
  calendar: "CALENDAR",
  pipeline: "PIPELINE",
  emailMarketing: "EMAIL_MARKETING",
  aiActions: "AI_ACTIONS",
} as const;

function canOpen(id: NavigationItem["id"], seat: AccountSeatDTO): boolean {
  if (id === "home" || id === "styleguide" || id === "settings") return true;
  // Whoever can create what some kind of model creates.
  if (id === "marketplace")
    return MARKETPLACE_KINDS.some((kind) => canUseMarketplaceKind(kind, seat));
  return seat.features.includes(required[id]);
}

export function navigationFor(seat?: AccountSeatDTO) {
  return seat
    ? navigationItems.filter(({ id }) => canOpen(id, seat))
    : navigationItems;
}
