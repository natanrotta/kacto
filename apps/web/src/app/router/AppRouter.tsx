import { useAuth } from "@/modules/auth";
import { permissionScope } from "@/core/query/sessionScope";
import { useMenuCounts } from "@/app/layout/useMenuCounts";
import { Box, Center } from "@chakra-ui/react";
import { DelayedSkeleton } from "@/design-system/feedback/DelayedSkeleton";
import { SectionCardSkeleton } from "@/design-system/feedback/SectionCardSkeleton";
import { useFeature } from "@/core/access/FeatureContext";
import {
  memo,
  Suspense,
  useDeferredValue,
  type PropsWithChildren,
} from "react";
import {
  type Location,
  matchPath,
  Navigate,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";
import { ROUTE_PATHS } from "@/app/router/RoutePaths";
import { ProtectedRoute } from "@/app/router/guards/ProtectedRoute";
import { PublicOnlyRoute } from "@/app/router/guards/PublicOnlyRoute";
import { NotFoundPage } from "@/app/router/NotFoundPage";
import { RouteErrorBoundary } from "@/app/router/RouteErrorBoundary";
import { PageTransition } from "@/app/router/PageTransition";
import { AppShell } from "@/app/layout/AppShell";
import { LiveEventsProvider } from "@/shared/contexts/LiveEventsProvider";
import { RouteProgress } from "./RouteProgress";
import { useIncomingMessageSound } from "@/modules/conversations";
import { HistorySyncWidget, type Device } from "@/modules/devices";
import { BulkProgress } from "@/modules/bulk-operations";
import { ContactImportWidget, ContactImportModal } from "@/modules/contacts";

import { CornerStack } from "@/app/layout/CornerStack";

import {
  AuthEntryPage,
  EmailVerificationPage,
  ForgotPasswordPage,
  ResetPasswordPage,
} from "@/modules/auth/routes";
import { ApiReferencePage, OAuthConsentPage } from "@/modules/account/routes";
import { ModulesPage } from "@/modules/platform/routes";
import { DeviceDetailPage, DevicesListPage } from "@/modules/devices/routes";
import { SettingsPage } from "@/modules/settings/routes";
import { ContactsPage } from "@/modules/contacts/routes";
import {
  StyleguidePage,
  StyleguideGallery,
  DevQuickLogin,
} from "./developmentRoutes";
import { CalendarPage, CalendarConfirmation } from "@/modules/calendar/routes";
import { CalendarLauncher } from "./CalendarLauncher";
import { PipelinePage } from "@/modules/pipeline/routes";
import { EmailMarketingPage } from "@/modules/email-marketing/routes";
import { DeviceSandbox } from "@/modules/messaging/routes";
import { MarketplacePage } from "@/modules/marketplace/routes";
import { AiActionsPage } from "@/modules/ai-actions/routes";
import { InboxPage } from "@/modules/conversations/routes";
import { HomePage } from "@/modules/home/routes";
import { TemplatesPage } from "@/modules/templates/routes";

// Keyed by the device: another device starts with a clean form and preview.
const renderDeviceSandbox = (device: Device) => (
  <DeviceSandbox key={device.id} device={device} />
);
// Keep the original module URLs and their query parameters usable within Settings.
const settings = (
  <SettingsPage devices={<DevicesListPage />} templates={<TemplatesPage />} />
);

// Layout route for the public (auth) screens. They render outside the shell,
// so without this boundary a render error there would take down the whole app
// through GlobalErrorBoundary.
function PublicLayout() {
  const location = useLocation();
  return (
    <RouteErrorBoundary locationKey={location.key}>
      <Suspense
        fallback={
          <Center minH="100dvh">
            <DelayedSkeleton>
              <Box w="sm" maxW="90vw">
                <SectionCardSkeleton lines={5} />
              </Box>
            </DelayedSkeleton>
          </Center>
        }
      >
        <PageTransition pageOf={pageOf} />
      </Suspense>
    </RouteErrorBoundary>
  );
}

// The shell shows unread chats and the count of Ações da IA: composed
// here, because `shared` does not read a module. Mounted only with a session, which is
// why the shell stays alive across navigations.
function ShellWithInbox({ children }: PropsWithChildren) {
  const { user } = useAuth();
  const contacts = useFeature("CONTACTS");
  const pipeline = useFeature("PIPELINE");
  const imports = useFeature("CONTACT_IMPORTS");
  const qr = useFeature("WHATSAPP_QR");
  const devices = useFeature("DEVICES");
  const counts = useMenuCounts();
  useIncomingMessageSound();
  return (
    <AppShell counts={counts}>
      <CalendarLauncher key={permissionScope(user)}>
        {children}
      </CalendarLauncher>
      {/* The background work over every page: the imports of WhatsApp Web
          history and of contacts. */}
      <CornerStack>
        {(contacts || pipeline) && <BulkProgress />}
        {imports && <ContactImportWidget />}
        {qr && devices && <HistorySyncWidget />}
      </CornerStack>
      {/* Closing the last operation must not close the file chooser it opens. */}
      {imports && <ContactImportModal />}
    </AppShell>
  );
}

// Settings keeps its shell while the template editor swaps a new draft's URL
// for the saved template's.
const pageOf = (pathname: string): string => {
  if (pathname === ROUTE_PATHS.register) return ROUTE_PATHS.signIn;
  if (matchPath(ROUTE_PATHS.pipeline, pathname))
    return ROUTE_PATHS.pipelineBoard;
  if (pathname.startsWith(ROUTE_PATHS.styleguide + "/"))
    return ROUTE_PATHS.styleguide;
  return pathname === ROUTE_PATHS.templates ||
    pathname === ROUTE_PATHS.devices ||
    matchPath(ROUTE_PATHS.customFieldTemplate, pathname)
    ? ROUTE_PATHS.settings
    : pathname;
};

// Single layout route for all protected pages. AppShell + rail stay mounted
// across navigations — only the content inside PageTransition swaps, with a
// transition keyed by page. The live stream is
// one per session: it opens with the session and closes when it ends.
function ProtectedLayout() {
  const { user } = useAuth();
  const location = useLocation();
  return (
    <ProtectedRoute>
      <LiveEventsProvider>
        <ShellWithInbox>
          <RouteErrorBoundary locationKey={location.key}>
            <PageTransition
              key={permissionScope(user)}
              pageOf={pageOf}
              inShell
            />
          </RouteErrorBoundary>
        </ShellWithInbox>
      </LiveEventsProvider>
    </ProtectedRoute>
  );
}

// Let React prepare navigation concurrently. The shell has a fresh Suspense
// boundary per page, while public forms can remain visible during an import.
export function AppRouter() {
  const location = useLocation();
  const deferred = useDeferredValue(location);
  const pending = pageOf(deferred.pathname) !== pageOf(location.pathname);
  return (
    <>
      <RouteProgress pending={pending} />
      <AppRoutes location={pending ? deferred : location} />
    </>
  );
}

const AppRoutes = memo(function AppRoutes({
  location,
}: {
  location: Location;
}) {
  return (
    <Routes location={location}>
      <Route element={<PublicLayout />}>
        <Route
          path={ROUTE_PATHS.calendarConfirm}
          element={<CalendarConfirmation />}
        />
        {StyleguidePage && (
          <Route
            path={`${ROUTE_PATHS.styleguide}/*`}
            element={
              <ProtectedRoute>
                <StyleguidePage />
              </ProtectedRoute>
            }
          />
        )}
        {[ROUTE_PATHS.signIn, ROUTE_PATHS.register].map((path) => (
          <Route
            key={path}
            path={path}
            element={
              <PublicOnlyRoute>
                <AuthEntryPage
                  quickLogin={
                    DevQuickLogin && (
                      <Suspense fallback={null}>
                        <DevQuickLogin />
                      </Suspense>
                    )
                  }
                />
              </PublicOnlyRoute>
            }
          />
        ))}
        {/* E-mail confirmation step (between sign-up and the app). Standalone:
            the user holds a scoped verify-email token, not a full session, so
            neither PublicOnlyRoute nor ProtectedRoute applies. */}
        <Route
          path={ROUTE_PATHS.verifyEmail}
          element={<EmailVerificationPage />}
        />
        <Route
          path={ROUTE_PATHS.forgotPassword}
          element={
            <PublicOnlyRoute>
              <ForgotPasswordPage />
            </PublicOnlyRoute>
          }
        />
        <Route
          path={ROUTE_PATHS.resetPassword}
          element={<ResetPasswordPage />}
        />
        {/* The consent of an OAuth connection: with a session, and with no
            shell. Without one, sign-in brings the user back to this URL. */}
        <Route
          path={ROUTE_PATHS.oauthConsent}
          element={
            <ProtectedRoute>
              <OAuthConsentPage />
            </ProtectedRoute>
          }
        />
      </Route>

      {/* Protected routes share a single AppShell via the layout route below.
          This avoids remounting the shell / sidebar on every navigation. */}
      <Route element={<ProtectedLayout />}>
        <Route path={ROUTE_PATHS.home} element={<HomePage />} />

        <Route path={ROUTE_PATHS.devices} element={settings} />
        <Route
          path={ROUTE_PATHS.deviceDetail}
          element={<DeviceDetailPage renderSandbox={renderDeviceSandbox} />}
        />

        <Route path={ROUTE_PATHS.inbox} element={<InboxPage />} />
        <Route path={ROUTE_PATHS.contacts} element={<ContactsPage />} />
        <Route path={ROUTE_PATHS.calendar} element={<CalendarPage />} />
        <Route path={ROUTE_PATHS.pipeline} element={<PipelinePage />} />
        <Route
          path={ROUTE_PATHS.emailMarketing}
          element={<EmailMarketingPage />}
        />
        <Route path={ROUTE_PATHS.templates} element={settings} />

        <Route path="/platform/modules" element={<ModulesPage />} />
        <Route path={ROUTE_PATHS.settings} element={settings} />
        <Route path={ROUTE_PATHS.customFieldTemplate} element={settings} />
        <Route path={ROUTE_PATHS.aiActions} element={<AiActionsPage />} />
        <Route path={ROUTE_PATHS.marketplace} element={<MarketplacePage />} />
        <Route
          path="/api"
          element={<Navigate to={ROUTE_PATHS.api} replace />}
        />
        <Route path={ROUTE_PATHS.apiReference} element={<ApiReferencePage />} />

        {StyleguideGallery ? (
          <Route
            path={`${ROUTE_PATHS.styleguide}/galeria`}
            element={<StyleguideGallery />}
          />
        ) : null}

        <Route path={ROUTE_PATHS.notFound} element={<NotFoundPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
});
