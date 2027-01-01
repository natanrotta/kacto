import { Center, Spinner } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { Navigate, Outlet } from "react-router-dom";
import { ROUTE_PATHS } from "@/app/router/RoutePaths";
import { useAuth } from "@/modules/auth/hooks/useAuth";

/**
 * The gate of every route but the sign-in. It only decides what is drawn: the
 * API checks the session again on each request.
 */
export function RequireSupport() {
  const { user, isLoading } = useAuth();
  const { t } = useTranslation("admin");

  if (isLoading)
    return (
      <Center
        h="100dvh"
        bg="bg.canvas"
        role="status"
        aria-label={t("session.loading")}
      >
        <Spinner size="lg" color="text.brand" />
      </Center>
    );
  if (!user?.isSupport) return <Navigate to={ROUTE_PATHS.signIn} replace />;
  return <Outlet />;
}
