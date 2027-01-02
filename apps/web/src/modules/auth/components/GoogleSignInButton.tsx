import { Button, Flex } from "@chakra-ui/react";
import { GoogleLogin, GoogleOAuthProvider } from "@react-oauth/google";
import { useReducer } from "react";
import { useTranslation } from "react-i18next";
import { Notice } from "@/design-system/feedback/Notice";
import {
  useGoogleSignInButtonController,
  type GoogleSignInButtonProps,
} from "../hooks/useGoogleSignInButtonController";

export function GoogleSignInButton(props: GoogleSignInButtonProps) {
  const { i18n } = useTranslation("auth");
  const [attempt, retry] = useReducer((n: number) => n + 1, 0);

  // The provider reads the locale when it mounts. Isolate late script
  // callbacks from a previous language or a timed-out attempt.
  return (
    <GoogleButtonAttempt
      key={`${i18n.language}:${attempt}`}
      {...props}
      retry={retry}
    />
  );
}

function GoogleButtonAttempt(
  props: GoogleSignInButtonProps & { retry: () => void },
) {
  const { t, i18n } = useTranslation("auth");
  const { containerRef, width, colorMode, status, loaded, failed } =
    useGoogleSignInButtonController();
  const creating = props.mode === "register";
  const label = t(`${props.mode}.google`);

  return (
    <Flex
      ref={containerRef}
      data-cy="google-signin"
      role="group"
      aria-label={label}
      minH="44px"
      align="center"
      justify="center"
    >
      {status === "error" ? (
        <Notice
          tone="error"
          action={
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={props.retry}
            >
              {t("common:actions.retry")}
            </Button>
          }
        >
          {t("googleUnavailable")}
        </Notice>
      ) : (
        <GoogleOAuthProvider
          clientId={props.clientId}
          locale={i18n.language}
          onScriptLoadSuccess={loaded}
          onScriptLoadError={failed}
        >
          {status === "loading" || !width ? (
            <Button
              type="button"
              variant="outline"
              w="full"
              loading
              loadingText={label}
            >
              {label}
            </Button>
          ) : (
            // Chrome can ignore clicks on a transparent cross-origin iframe.
            // Keep the Google control itself visible and at its native scale.
            <GoogleLogin
              onSuccess={({ credential }) => {
                if (credential) props.onSuccess(credential);
                else props.onError();
              }}
              onError={props.onError}
              theme={colorMode === "dark" ? "filled_black" : "outline"}
              size="large"
              shape="rectangular"
              context={creating ? "signup" : "signin"}
              text={creating ? "signup_with" : "signin_with"}
              width={width}
            />
          )}
        </GoogleOAuthProvider>
      )}
    </Flex>
  );
}
