export type {
  AuthUser,
  AuthSession,
  SignInInput,
  SignUpInput,
  GoogleSignInInput,
  UpdateProfileInput,
} from "@/modules/auth/domain/entities/AuthUser";

export { useAuth } from "@/modules/auth/context/useAuth";
export {
  useUserAvatarRef,
  useSessionUserId,
} from "@/modules/auth/hooks/useUserAvatarRef";
export {
  useChangeLanguage,
  type LanguageOption,
} from "@/modules/auth/hooks/useChangeLanguage";
export {
  getPostAuthDestination,
  resolveSignInRedirect,
} from "@/modules/auth/utils/postAuthDestination";
export { useSelectAccount } from "./context/useSelectAccount";
export { PasswordStrengthIndicator } from "./components/PasswordStrengthIndicator";

export { useActiveSeat } from "./hooks/useActiveSeat";
