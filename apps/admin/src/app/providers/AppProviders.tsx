import type { PropsWithChildren } from "react";
import { GoogleOAuthProvider } from "@react-oauth/google";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "@/core/query/queryClient";
import { COLOR_MODE_STORAGE_KEY } from "@/design-system/foundations/theme";
import { Provider as ChakraUIProvider } from "@/design-system/primitives/provider";
import { Toaster } from "@/design-system/primitives/toaster";
import { AuthProvider } from "@/modules/auth/context/AuthContext";

const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID ?? "";

export function AppProviders({ children }: PropsWithChildren) {
  return (
    <ChakraUIProvider defaultTheme="system" storageKey={COLOR_MODE_STORAGE_KEY}>
      <Toaster />
      <QueryClientProvider client={queryClient}>
        <GoogleOAuthProvider clientId={googleClientId}>
          <AuthProvider>{children}</AuthProvider>
        </GoogleOAuthProvider>
      </QueryClientProvider>
    </ChakraUIProvider>
  );
}
