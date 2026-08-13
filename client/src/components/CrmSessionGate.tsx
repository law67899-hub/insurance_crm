import { useState, useSyncExternalStore } from "react";
import { crmAuth, isFormalCrmConfigured } from "@/lib/crmAuth";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const isDemoMode = import.meta.env.VITE_CRM_DEMO_MODE === "true";

const subscribeToCrmAuth = (listener: () => void) =>
  crmAuth.subscribe(() => listener());
const crmAuthSessionSnapshot = () => crmAuth.hasStoredSession();
const emptyServerSnapshot = () => false;

export function CrmSessionGate({ children }: { children: React.ReactNode }) {
  const hasStoredSession = useSyncExternalStore(
    subscribeToCrmAuth,
    crmAuthSessionSnapshot,
    emptyServerSnapshot
  );
  const sessionQuery = trpc.crmSession.useQuery(undefined, {
    enabled: isFormalCrmConfigured && !isDemoMode,
    retry: false,
  });
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const utils = trpc.useUtils();

  if (isDemoMode) return <>{children}</>;
  if (!isFormalCrmConfigured) {
    return (
      <div className="mx-auto flex min-h-[30vh] w-full max-w-xl items-center justify-center">
        <div
          className="w-full rounded-2xl border border-amber-300 bg-amber-50 p-6 text-amber-950 shadow-sm"
          role="alert"
        >
          <h1 className="text-lg font-semibold">尚未設定正式 CRM 登入</h1>
          <p className="mt-2 text-sm">
            請設定 VITE_SUPABASE_URL 與
            VITE_SUPABASE_ANON_KEY；目前已安全停止資料頁面讀取。若只要本機合成資料，請明確開啟
            VITE_CRM_DEMO_MODE=true。
          </p>
        </div>
      </div>
    );
  }
  if (sessionQuery.isLoading) {
    return (
      <div className="flex min-h-[30vh] items-center justify-center text-sm text-muted-foreground">
        正在確認 CRM 工作階段…
      </div>
    );
  }
  if (hasStoredSession && sessionQuery.data) return <>{children}</>;

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await crmAuth.signIn(email.trim(), password);
      await utils.crmSession.invalidate();
    } catch {
      setError("登入失敗，請確認帳號、密碼與正式 CRM 專案設定。");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[55vh] w-full max-w-md items-center justify-center">
      <form
        onSubmit={submit}
        className="w-full space-y-5 rounded-2xl border bg-card p-6 shadow-sm"
        aria-label="CRM 登入"
      >
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.16em] text-primary">
            Formal CRM
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight">
            登入 CRM 工作階段
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            請使用 Supabase Auth 帳號登入，才能讀取工作區資料。
          </p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="crm-email">電子信箱</Label>
          <Input
            id="crm-email"
            value={email}
            onChange={event => setEmail(event.target.value)}
            type="email"
            autoComplete="email"
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="crm-password">密碼</Label>
          <Input
            id="crm-password"
            value={password}
            onChange={event => setPassword(event.target.value)}
            type="password"
            autoComplete="current-password"
            required
          />
        </div>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" disabled={submitting} className="w-full">
          {submitting ? "登入中…" : "登入"}
        </Button>
      </form>
    </div>
  );
}
