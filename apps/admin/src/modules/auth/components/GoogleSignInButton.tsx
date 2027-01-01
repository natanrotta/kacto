import { useEffect, useRef, useState } from "react";
import { Box, Flex } from "@chakra-ui/react";
import { GoogleLogin } from "@react-oauth/google";
import { useTranslation } from "react-i18next";
import google from "@/assets/auth/google.svg";
import { useColorMode } from "@/design-system/primitives/color-mode";

interface GoogleSignInButtonProps {
  onSuccess: (credential: string) => void;
  onError: () => void;
}

/** The Google widget receives focus and clicks directly and returns the
 *  credential. Its visible label is the panel's own. */
export function GoogleSignInButton({
  onSuccess,
  onError,
}: GoogleSignInButtonProps) {
  const { t } = useTranslation("admin");
  const { colorMode } = useColorMode();
  const containerRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  // The widget takes its width in pixels, so it follows the container's.
  useEffect(() => {
    const node = containerRef.current;
    if (!node) return;
    const measure = () => setWidth(Math.min(400, Math.floor(node.offsetWidth)));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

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
        {t("signIn.google")}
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
              if (response.credential) onSuccess(response.credential);
            }}
            onError={onError}
            theme={colorMode === "dark" ? "filled_black" : "outline"}
            size="large"
            shape="rectangular"
            text="signin_with"
            width={String(width)}
          />
        )}
      </Flex>
    </Box>
  );
}
