import { useQuery } from "@tanstack/react-query";

import { SmsSimulator } from "./components/SmsSimulator";
import { api } from "./lib/api";
import type { Health } from "./types";

function ApiStatus() {
  // Live liveness probe — the page's one signature element and a small nod to
  // the operational-visibility surfaces this product is really about.
  const health = useQuery({
    queryKey: ["health"],
    queryFn: () => api.get<Health>("/health"),
    refetchInterval: 10_000,
    retry: false,
  });

  const healthy = health.data?.status === "ok";
  const label = health.isLoading ? "Checking API" : healthy ? "API healthy" : "API unreachable";
  const dot = health.isLoading ? "bg-amber-400" : healthy ? "bg-emerald-500" : "bg-red-500";

  return (
    <div className="flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-600">
      <span className={`inline-block h-2 w-2 rounded-full ${dot}`} aria-hidden />
      {label}
    </div>
  );
}

export default function App() {
  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-6 py-4">
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-slate-900">
              SMS Selling Agent
              <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs font-normal text-slate-500">
                simulator
              </span>
            </h1>
            <p className="text-sm text-slate-500">
              Text the agent as different buyers — it negotiates over SMS.
            </p>
          </div>
          <ApiStatus />
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-6 py-8">
        <SmsSimulator />
      </main>
    </div>
  );
}
