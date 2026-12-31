/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** API origin. Unset falls back to the same-origin `/api` proxy. */
  readonly VITE_API_URL?: string;
  /** Google OAuth client id for the Sign in with Google button. */
  readonly VITE_GOOGLE_CLIENT_ID?: string;
  /** Bugsnag browser notifier API key. Unset disables error reporting. */
  readonly VITE_BUGSNAG_API_KEY?: string;
  /** Release stamp forwarded to Bugsnag; falls back to __APP_VERSION__. */
  readonly VITE_APP_VERSION?: string;
  /** `false` hides the local quick login (the e2e server sets it). */
  readonly VITE_DEV_QUICK_LOGIN?: string;
  readonly VITE_QUERY_DEVTOOLS?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

/** Build-time version stamp injected by Vite's `define` (see vite.config.ts). */
declare const __APP_VERSION__: string;

declare module "virtual:kacto-guide-usage" {
  export const contracts: Record<
    string,
    {
      file: string;
      layer: "global" | "entity" | "product";
      props: {
        name: string;
        required: boolean;
        initial?: string;
        type: string;
      }[];
    }
  >;
  const usage: Record<string, string[]>;
  export default usage;
}
