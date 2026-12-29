import { lazyWithRetry } from "@/app/router/lazyWithRetry";
export const AuthEntryPage = lazyWithRetry(() =>
  import("./pages/AuthEntryPage").then((m) => ({ default: m.AuthEntryPage })),
);
export const EmailVerificationPage = lazyWithRetry(() =>
  import("./pages/EmailVerificationPage").then((m) => ({
    default: m.EmailVerificationPage,
  })),
);
export const ForgotPasswordPage = lazyWithRetry(() =>
  import("./pages/ForgotPasswordPage").then((m) => ({
    default: m.ForgotPasswordPage,
  })),
);
export const ResetPasswordPage = lazyWithRetry(() =>
  import("./pages/ResetPasswordPage").then((m) => ({
    default: m.ResetPasswordPage,
  })),
);
