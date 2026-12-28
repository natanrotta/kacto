import { AppProviders } from "./providers/AppProviders";
import { AppRouter } from "./router/AppRouter";
import { GlobalErrorBoundary } from "@/app/GlobalErrorBoundary";

export function App() {
  return (
    <GlobalErrorBoundary>
      <AppProviders>
        <AppRouter />
      </AppProviders>
    </GlobalErrorBoundary>
  );
}
