/**
 * Optional analytics bootstrap.
 *
 * Analytics is disabled when no approved endpoint and website id are supplied.
 * When configured, the script loads after the browser's first idle period so
 * it does not delay the initial CRM screen or inflate the main bundle.
 */
export function initializeAnalytics() {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return;
  }

  const endpoint = String(import.meta.env.VITE_ANALYTICS_ENDPOINT ?? "")
    .trim()
    .replace(/\/$/, "");
  const websiteId = String(import.meta.env.VITE_ANALYTICS_WEBSITE_ID ?? "").trim();

  if (!endpoint || !websiteId) return;
  if (document.querySelector('script[data-crm-analytics="umami"]')) return;

  const load = () => {
    const script = document.createElement("script");
    script.defer = true;
    script.src = `${endpoint}/umami`;
    script.dataset.websiteId = websiteId;
    script.dataset.crmAnalytics = "umami";
    script.crossOrigin = "anonymous";
    document.head.appendChild(script);
  };

  const idle = (
    window as Window & {
      requestIdleCallback?: (
        callback: () => void,
        options?: { timeout: number }
      ) => number;
    }
  ).requestIdleCallback;

  if (idle) {
    idle(load, { timeout: 2000 });
  } else {
    window.setTimeout(load, 1200);
  }
}
