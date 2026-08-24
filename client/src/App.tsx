import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { Route, Switch } from "wouter";
import { lazy, Suspense } from "react";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import DashboardLayout from "./components/DashboardLayout";
import Home from "./pages/Home";
import type { SettingsSection } from "./pages/SettingsPage";

// Keep the dashboard shell in the first bundle; load feature-heavy pages only
// when the user opens them.
const ClientsPage = lazy(() => import("./pages/ClientsPage"));
const ClientDetailPage = lazy(() => import("./pages/ClientDetailPage"));
const PoliciesPage = lazy(() => import("./pages/PoliciesPage"));
const SchedulesPage = lazy(() => import("./pages/SchedulesPage"));
const RemindersPage = lazy(() => import("./pages/RemindersPage"));
const ClaimRecordsPage = lazy(() => import("./pages/ClaimRecordsPage"));
const HouseholdsPage = lazy(() => import("./pages/HouseholdsPage"));
const OrganizationsPage = lazy(() => import("./pages/OrganizationsPage"));
const EnterprisePoliciesPage = lazy(() => import("./pages/EnterprisePoliciesPage"));
const ImportReviewPage = lazy(() => import("./pages/ImportReviewPage"));
const MessageLibraryPage = lazy(() => import("./pages/MessageLibraryPage"));
const SettingsPage = lazy(() => import("./pages/SettingsPage"));

function Router() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">
          載入功能頁面中…
        </div>
      }
    >
      <Switch>
      <Route path={"/"}>
        {() => (
          <DashboardLayout>
            <Home />
          </DashboardLayout>
        )}
      </Route>
      <Route path={"/clients"}>
        {() => (
          <DashboardLayout>
            <ClientsPage />
          </DashboardLayout>
        )}
      </Route>
      <Route path={"/clients/:clientId"}>
        {(params) => (
          <DashboardLayout>
            <ClientDetailPage clientId={params.clientId} />
          </DashboardLayout>
        )}
      </Route>
      <Route path={"/policies"}>
        {() => (
          <DashboardLayout>
            <PoliciesPage />
          </DashboardLayout>
        )}
      </Route>
      <Route path={"/households"}>
        {() => (
          <DashboardLayout>
            <HouseholdsPage />
          </DashboardLayout>
        )}
      </Route>
      <Route path={"/organizations"}>
        {() => (
          <DashboardLayout>
            <OrganizationsPage />
          </DashboardLayout>
        )}
      </Route>
      <Route path={"/enterprise-policies"}>
        {() => (
          <DashboardLayout>
            <EnterprisePoliciesPage />
          </DashboardLayout>
        )}
      </Route>
      <Route path={"/imports"}>
        {() => (
          <DashboardLayout>
            <ImportReviewPage />
          </DashboardLayout>
        )}
      </Route>
      <Route path={"/message-library"}>
        {() => (
          <DashboardLayout>
            <MessageLibraryPage />
          </DashboardLayout>
        )}
      </Route>
      <Route path={"/schedules"}>
        {() => (
          <DashboardLayout>
            <SchedulesPage />
          </DashboardLayout>
        )}
      </Route>
      <Route path={"/reminders"}>
        {() => (
          <DashboardLayout>
            <RemindersPage />
          </DashboardLayout>
        )}
      </Route>
      <Route path={"/claims"}>
        {() => (
          <DashboardLayout>
            <ClaimRecordsPage />
          </DashboardLayout>
        )}
      </Route>
      <Route path={"/settings"}>
        {() => (
          <DashboardLayout>
            <SettingsPage />
          </DashboardLayout>
        )}
      </Route>
      <Route path={"/settings/:section"}>
        {(params) => (
          <DashboardLayout>
            <SettingsPage section={params.section as SettingsSection} />
          </DashboardLayout>
        )}
      </Route>
      <Route path={"/404"} component={NotFound} />
      {/* Final fallback route */}
      <Route component={NotFound} />
      </Switch>
    </Suspense>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="light">
        <TooltipProvider>
          <Toaster />
          <Router />
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
