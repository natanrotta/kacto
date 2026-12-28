import { GoogleLogin } from "@react-oauth/google";
import { Box } from "@chakra-ui/react";

import { useGoogleSignInButtonController } from "@/modules/auth/hooks/useGoogleSignInButtonController";
import type { GoogleSignInButtonProps } from "@/modules/auth/hooks/useGoogleSignInButtonController";

/**
 * Google sign-in button standardized to the login card: follows the app color
 * mode (dark → filled_black, light → outline), spans the card width, and is
 * localized to the active UI language. It still emits the GSI `credential`
 * (id_token JWT) consumed by the existing `POST /auth/google` flow — behavior is
 * unchanged, only the presentation.
 *
 * `useColorMode` here is the deliberate exception to the "no color-mode
 * conditionals" rule: `theme` is the ONLY way to make a third-party GSI widget
 * follow light/dark, and a semantic token can't drive a JS string prop.
 * Toggling the color mode re-renders `GoogleLogin` with a new `theme`, which
 * re-inits the GSI button — that re-init is expected; it's how the button
 * tracks the theme.
 */
export function GoogleSignInButton(props: GoogleSignInButtonProps) {
  const { onSuccess, onError, colorMode, containerRef, width } =
    useGoogleSignInButtonController(props);

  return (
    <Box
      ref={containerRef}
      data-cy="google-signin"
      w="100%"
      minH="40px"
      display="flex"
      justifyContent="center"
    >
      {/* Render only after the first measurement: GSI needs a real px width
          (it ignores "100%"), and the minH above reserves space so swapping in
          the measured button doesn't shift the layout. */}
      {width > 0 && (
        <GoogleLogin
          onSuccess={(response) => {
            if (response.credential) {
              onSuccess(response.credential);
            }
          }}
          onError={onError}
          theme={colorMode === "dark" ? "filled_black" : "outline"}
          size="large"
          shape="rectangular"
          text="continue_with"
          width={String(width)}
        />
      )}
    </Box>
  );
}
