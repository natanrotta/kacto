export const ROUTE_PATHS = {
  signIn: "/sign-in",
  register: "/register",
  forgotPassword: "/forgot-password",
  resetPassword: "/reset-password",
  verifyEmail: "/verify-email",

  home: "/",
  devices: "/devices",
  deviceDetail: "/devices/:id",
  inbox: "/inbox",
  templates: "/templates",
  contacts: "/contacts",
  /** The contacts, with the manager of their tags open. */
  contactTags: "/contacts?manage=tags",
  calendar: "/calendar",
  calendarConfirm: "/calendar/confirm",
  emailMarketing: "/email-marketing",
  pipelineBoard: "/pipeline",
  /** The board of an origin; with no id, the last one opened. */
  pipeline: "/pipeline/:pipelineId?",
  aiActions: "/ai-actions",
  marketplace: "/marketplace",
  api: "/settings?tab=api",
  mcp: "/settings?tab=mcp",
  /** Every REST route and MCP tool, like a Swagger. */
  apiReference: "/api/reference",
  settings: "/settings",
  /** The editor of a template of custom fields; `new` is one not saved yet. */
  customFieldTemplate: "/settings/custom-fields/:templateId",
  /** The consent of an OAuth connection to the MCP server: outside the shell. */
  oauthConsent: "/oauth/consent",

  notFound: "/404",

  /** DEV-only design-system gallery — never mounted in a production build. */
  styleguide: "/dev/styleguide",
} as const;
