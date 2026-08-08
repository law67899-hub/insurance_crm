import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { Route, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import DashboardLayout from "./components/DashboardLayout";
import Home from "./pages/Home";
import ClientsPage from "./pages/ClientsPage";
import ClientDetailPage from "./pages/ClientDetailPage";
import PoliciesPage from "./pages/PoliciesPage";
import SchedulesPage from "./pages/SchedulesPage";
import RemindersPage from "./pages/RemindersPage";
import ClaimRecordsPage from "./pages/ClaimRecordsPage";
import HouseholdsPage from "./pages/HouseholdsPage";
import OrganizationsPage from "./pages/OrganizationsPage";
import EnterprisePoliciesPage from "./pages/EnterprisePoliciesPage";
import ImportReviewPage from "./pages/ImportReviewPage";
import SettingsPage, { type SettingsSection } from "./pages/SettingsPage";

function Router() {
  return (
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
