import { GoogleLogin } from "@react-oauth/google";
import google from "@/assets/auth/google.svg";
import { useTranslation } from "react-i18next";
import { Box, Flex } from "@chakra-ui/react";

import { useGoogleSignInButtonController } from "@/modules/auth/hooks/useGoogleSignInButtonController";
import type { GoogleSignInButtonProps } from "@/modules/auth/hooks/useGoogleSignInButtonController";

/** The Google widget receives focus and clicks directly and returns the
 *  credential. Its visible label follows the rest of the entry card. */
export function GoogleSignInButton(props: GoogleSignInButtonProps) {
  const { onSuccess, onError, colorMode, containerRef, width } =
    useGoogleSignInButtonController(props);

  const { t } = useTranslation("auth");
  const creating = props.mode === "register";
  return (
    <Box
      ref={containerRef}
      data-cy="google-signin"
      position="relative"
      h="44px"
      borderRadius="10px"
      borderWidth="1px"
      borderColor="border.default"
      overflow="hidden"
      _hover={{ bg: "bg.muted", borderColor: "border.strong" }}
      _focusWithin={{ boxShadow: "input-focus", borderColor: "border.focus" }}
    >
      <Flex
        aria-hidden
        h="full"
        align="center"
        justify="center"
        gap="10px"
        fontSize="md"
        fontWeight="600"
        color="text.primary"
        pointerEvents="none"
      >
        <img src={google} alt="" width="18" height="18" />
        {t(`${props.mode}.google`)}
      </Flex>
      <Flex
        position="absolute"
        inset={0}
        align="center"
        justify="center"
        opacity={0}
        transform="scaleY(1.1)"
      >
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
            context={creating ? "signup" : "signin"}
            text={creating ? "signup_with" : "signin_with"}
            width={String(width)}
          />
        )}
      </Flex>
    </Box>
  );
}
