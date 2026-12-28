import { matchPath } from "react-router-dom";
import {
  type AccountSeatDTO,
  canUseMarketplaceKind,
  MARKETPLACE_KINDS,
} from "@pingo/shared-types";
import {
  FiFileText,
  FiKanban,
  FiLayers,
  FiMail,
  FiMessageCircle,
  FiSmartphone,
  FiSparkles,
  FiStore,
  FiUsers,
} from "@/shared/components/icons";
import type { IconType } from "@/shared/components/icons";
import { ROUTE_PATHS } from "@/app/router/RoutePaths";

export interface NavigationItem {
  id:
    | "inbox"
    | "contacts"
    | "pipeline"
    | "emailMarketing"
    | "devices"
    | "templates"
    | "aiActions"
    | "marketplace"
    | "styleguide";
  labelKey: string;
  to: string;
  icon: IconType;
  badge?: string;
  /** Wears the dot when a chat of the account has a message not read. */
  showsUnread?: boolean;
}

/** How many things wait for the user behind an item (Ações da IA). */
export type NavigationCounts = Partial<Record<NavigationItem["id"], number>>;

/** The rail and the bottom navigation, in this order. Settings is in the
 *  account menu; the Sandbox is a tab of each device. */
export const navigationItems: NavigationItem[] = [
  {
    id: "inbox",
    labelKey: "nav.inbox",
    to: ROUTE_PATHS.inbox,
    icon: FiMessageCircle,
    showsUnread: true,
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
    to: "/pipeline",
    icon: FiKanban,
  },
  {
    id: "emailMarketing",
    labelKey: "nav.emailMarketing",
    to: ROUTE_PATHS.emailMarketing,
    icon: FiMail,
  },
  {
    id: "devices",
    labelKey: "nav.devices",
    to: ROUTE_PATHS.devices,
    icon: FiSmartphone,
  },
  {
    id: "templates",
    labelKey: "nav.templates",
    to: ROUTE_PATHS.templates,
    icon: FiFileText,
  },
  {
    id: "aiActions",
    labelKey: "nav.aiActions",
    to: ROUTE_PATHS.aiActions,
    icon: FiSparkles,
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

/** The item of the page on screen, or -1. A prefix match: `/devices` stays
 *  active on `/devices/:id`. */
export function activeNavigationIndex(
  pathname: string,
  items = navigationItems,
): number {
  return items.findIndex(
    ({ to }) => matchPath({ path: to, end: false }, pathname) !== null,
  );
}

const required = {
  inbox: "INBOX",
  contacts: "CONTACTS",
  pipeline: "PIPELINE",
  emailMarketing: "EMAIL_MARKETING",
  devices: "DEVICES",
  templates: "TEMPLATES",
  aiActions: "AI_ACTIONS",
} as const;

function canOpen(id: NavigationItem["id"], seat: AccountSeatDTO): boolean {
  if (id === "styleguide") return true;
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
