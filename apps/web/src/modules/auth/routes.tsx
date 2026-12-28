import { lazyWithRetry } from "@/app/router/lazyWithRetry";
export const SignInPage = lazyWithRetry(() =>
  import("./pages/SignInPage").then((m) => ({ default: m.SignInPage })),
);
export const RegisterPage = lazyWithRetry(() =>
  import("./pages/RegisterPage").then((m) => ({ default: m.RegisterPage })),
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
