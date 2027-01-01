import { lazy } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "@/app/layout/AppShell";
import { ROUTE_PATHS } from "@/app/router/RoutePaths";
import { RequireSupport } from "@/modules/auth/components/RequireSupport";
import { SignInPage } from "@/modules/auth/pages/SignInPage";

const SiteLeadsPage = lazy(() =>
  import("@/modules/site-leads/pages/SiteLeadsPage").then((module) => ({
    default: module.SiteLeadsPage,
  })),
);

/** The sign-in is the only public route; everything else needs a support session. */
export function AppRouter() {
  return (
    <Routes>
      <Route path={ROUTE_PATHS.signIn} element={<SignInPage />} />
      <Route element={<RequireSupport />}>
        <Route element={<AppShell />}>
          <Route
            path={ROUTE_PATHS.home}
            element={<Navigate to={ROUTE_PATHS.siteLeads} replace />}
          />
          <Route path={ROUTE_PATHS.siteLeads} element={<SiteLeadsPage />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to={ROUTE_PATHS.home} replace />} />
    </Routes>
  );
}
