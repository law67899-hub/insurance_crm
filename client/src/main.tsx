import { trpc } from "@/lib/trpc";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { httpBatchLink, TRPCClientError } from "@trpc/client";
import { createRoot } from "react-dom/client";
import superjson from "superjson";
import App from "./App";
import { initializeAnalytics } from "./analytics";
import { getLoginUrl } from "./const";
import { crmAuth } from "./lib/crmAuth";
import { bindCrmAuthQueryCache } from "./lib/crmAuthQueryCache";
import { classifyUnauthorizedError } from "./lib/crmUnauthorized";
import "./index.css";

const queryClient = new QueryClient();
bindCrmAuthQueryCache(crmAuth, queryClient);
initializeAnalytics();

const redirectToLoginIfUnauthorized = (error: unknown) => {
  if (!(error instanceof TRPCClientError)) return;
  if (typeof window === "undefined") return;

  const disposition = classifyUnauthorizedError(error);
  if (disposition === "formal") {
    crmAuth.clearSession();
  } else if (disposition === "legacy") {
    window.location.href = getLoginUrl();
  }
};

queryClient.getQueryCache().subscribe(event => {
  if (event.type === "updated" && event.action.type === "error") {
    const error = event.query.state.error;
    redirectToLoginIfUnauthorized(error);
    console.error("[API Query Error]", error);
  }
});

queryClient.getMutationCache().subscribe(event => {
  if (event.type === "updated" && event.action.type === "error") {
    const error = event.mutation.state.error;
    redirectToLoginIfUnauthorized(error);
    console.error("[API Mutation Error]", error);
  }
});

const trpcClient = trpc.createClient({
  links: [
    httpBatchLink({
      url: "/api/trpc",
      transformer: superjson,
      async fetch(input, init) {
        const authHeaders = await crmAuth.authorizationHeaders();
        const headers = new Headers(init?.headers);
        if (authHeaders.authorization) {
          headers.set("Authorization", authHeaders.authorization);
        }
        return globalThis.fetch(input, {
          ...(init ?? {}),
          headers,
          credentials: "include",
        });
      },
    }),
  ],
});

createRoot(document.getElementById("root")!).render(
  <trpc.Provider client={trpcClient} queryClient={queryClient}>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </trpc.Provider>
);
