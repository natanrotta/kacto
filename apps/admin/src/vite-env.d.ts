/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** API origin. Unset falls back to the same-origin `/api` proxy. */
  readonly VITE_API_URL?: string;
  /** Google OAuth client id of the sign-in button. */
  readonly VITE_GOOGLE_CLIENT_ID?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
