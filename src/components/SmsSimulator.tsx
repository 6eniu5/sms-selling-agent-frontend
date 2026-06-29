import { useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { ApiError, api } from "../lib/api";
import type {
  Convo,
  InboundSmsAccepted,
  Listing,
  Message,
  Offer,
  Page,
} from "../types";

const POLL_MS = 1500;

function formatMoney(n: number): string {
  return `$${n.toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function statusClasses(status: string): string {
  switch (status) {
    case "pending":
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
    case "accepted":
      return "bg-emerald-100 text-emerald-800 border-emerald-300";
    case "rejected":
      return "bg-red-50 text-red-700 border-red-200";
    case "active":
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
    default:
      return "bg-slate-100 text-slate-600 border-slate-200";
  }
}

// --- Listing header -----------------------------------------------------------

function ListingHeader({ listing }: { listing: Listing }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">{listing.title}</h2>
          {listing.description && (
            <p className="mt-0.5 text-sm text-slate-500">{listing.description}</p>
          )}
        </div>
        <span
          className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${statusClasses(
            listing.status,
          )}`}
        >
          {listing.status}
        </span>
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
        <div>
          <dt className="text-xs uppercase tracking-wide text-slate-400">Min price</dt>
          <dd className="font-medium text-slate-900">{formatMoney(listing.min_price)}</dd>
        </div>
        <div>
          <dt className="text-xs uppercase tracking-wide text-slate-400">Closes</dt>
          <dd className="font-medium text-slate-900">
            {new Date(listing.ends_at).toLocaleString([], {
              month: "short",
              day: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            })}
          </dd>
        </div>
        <div>
          <dt className="text-xs uppercase tracking-wide text-slate-400">Seller</dt>
          <dd className="font-medium text-slate-900">{listing.seller_info || "—"}</dd>
        </div>
      </dl>
    </section>
  );
}

// --- Offers board (live leaderboard across all buyers) ------------------------

function OffersBoard({ listingId }: { listingId: number }) {
  const offersQuery = useQuery({
    queryKey: ["offers", listingId],
    queryFn: () => api.get<Page<Offer>>(`/api/listings/${listingId}/offers`),
    refetchInterval: POLL_MS,
  });

  const offers = offersQuery.data?.items ?? [];

  return (
    <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <header className="border-b border-slate-200 px-4 py-3">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          Offers
        </h3>
      </header>
      <div className="p-3">
        {offers.length === 0 ? (
          <p className="px-1 py-6 text-center text-sm text-slate-400">
            No offers yet.
          </p>
        ) : (
          <ul className="space-y-2">
            {offers.map((o) => (
              <li
                key={o.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-900">
                    {o.buyer_username}
                  </p>
                  <p className="font-mono text-sm text-slate-700">
                    {formatMoney(o.amount)}
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded-full border px-2 py-0.5 text-xs font-medium ${statusClasses(
                    o.status,
                  )}`}
                >
                  {o.status === "pending" ? "in the running" : o.status}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

// --- One buyer's SMS thread ---------------------------------------------------

function BuyerThread({ listing, buyer }: { listing: Listing; buyer: string }) {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState("");

  const convoQuery = useQuery({
    queryKey: ["convo", listing.id, buyer],
    queryFn: () =>
      api.get<Page<Convo>>(
        `/api/convos?listing_id=${listing.id}&buyer_username=${encodeURIComponent(buyer)}`,
      ),
    refetchInterval: POLL_MS,
  });
  const convo = convoQuery.data?.items[0] ?? null;

  const messagesQuery = useQuery({
    queryKey: ["messages", convo?.id],
    queryFn: () => api.get<Page<Message>>(`/api/convos/${convo!.id}/messages`),
    enabled: convo != null,
    refetchInterval: POLL_MS,
  });
  const messages = messagesQuery.data?.items ?? [];

  const sendSms = useMutation({
    mutationFn: (text: string) =>
      api.post<InboundSmsAccepted>("/api/sms/inbound", {
        buyer_username: buyer,
        text,
        listing_id: listing.id,
      }),
    onSuccess: () => {
      setDraft("");
      void queryClient.invalidateQueries({ queryKey: ["convo", listing.id, buyer] });
      void queryClient.invalidateQueries({ queryKey: ["messages", convo?.id] });
    },
  });

  function handleSend(event: FormEvent) {
    event.preventDefault();
    const text = draft.trim();
    if (!text) return;
    sendSms.mutate(text);
  }

  const awaitingAgent =
    messages.length > 0 && messages[messages.length - 1].sender === "buyer";

  return (
    <section className="flex h-[28rem] flex-col rounded-xl border border-slate-200 bg-white shadow-sm">
      <header className="border-b border-slate-200 px-4 py-3">
        <h3 className="text-sm font-semibold text-slate-900">
          {buyer} <span className="font-normal text-slate-400">· SMS to agent</span>
        </h3>
      </header>

      <div className="flex-1 space-y-2 overflow-y-auto px-4 py-3">
        {messages.length === 0 ? (
          <p className="py-12 text-center text-sm text-slate-400">
            Send a text below to start the conversation.
          </p>
        ) : (
          messages.map((m) => <Bubble key={m.id} message={m} />)
        )}
        {awaitingAgent && (
          <p className="pl-1 text-xs italic text-slate-400">agent is replying…</p>
        )}
      </div>

      <form onSubmit={handleSend} className="border-t border-slate-200 p-3">
        {sendSms.isError && (
          <p className="mb-2 text-xs text-red-600">
            {sendSms.error instanceof ApiError
              ? sendSms.error.message
              : "Could not send"}
          </p>
        )}
        <div className="flex gap-2">
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={`Text as ${buyer}… e.g. "I'll pay $700"`}
            aria-label="SMS text"
            className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-400 focus:ring-2 focus:ring-slate-900/10"
          />
          <button
            type="submit"
            disabled={sendSms.isPending || !draft.trim()}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {sendSms.isPending ? "Sending…" : "Send"}
          </button>
        </div>
      </form>
    </section>
  );
}

function Bubble({ message }: { message: Message }) {
  const isBuyer = message.sender === "buyer";
  return (
    <div className={`flex ${isBuyer ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[80%] rounded-2xl px-3 py-2 text-sm ${
          isBuyer
            ? "rounded-br-sm bg-slate-900 text-white"
            : "rounded-bl-sm bg-slate-100 text-slate-900"
        }`}
      >
        <p className="whitespace-pre-wrap">{message.content}</p>
        <div
          className={`mt-1 flex items-center gap-2 text-[10px] ${
            isBuyer ? "text-slate-300" : "text-slate-400"
          }`}
        >
          <span>{formatTime(message.created_at)}</span>
          {isBuyer && message.kind && (
            <span className="rounded bg-white/20 px-1 uppercase tracking-wide">
              {message.kind}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

// --- Top-level simulator ------------------------------------------------------

export function SmsSimulator() {
  const [buyers, setBuyers] = useState<string[]>(["alice", "bob"]);
  const [active, setActive] = useState("alice");
  const [newBuyer, setNewBuyer] = useState("");

  const listingQuery = useQuery({
    queryKey: ["listing"],
    queryFn: () => api.get<Page<Listing>>("/api/listings?limit=1"),
  });
  const listing = listingQuery.data?.items[0] ?? null;

  const canAdd = useMemo(() => {
    const name = newBuyer.trim();
    return name.length > 0 && !buyers.includes(name);
  }, [newBuyer, buyers]);

  function addBuyer(event: FormEvent) {
    event.preventDefault();
    const name = newBuyer.trim();
    if (!name || buyers.includes(name)) return;
    setBuyers((prev) => [...prev, name]);
    setActive(name);
    setNewBuyer("");
  }

  if (listingQuery.isLoading) {
    return <p className="py-12 text-center text-sm text-slate-500">Loading listing…</p>;
  }

  if (!listing) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-8 text-center">
        <p className="text-sm font-medium text-red-700">No active listing found.</p>
        <p className="mt-1 text-sm text-red-600">
          Is the backend running on <code className="font-mono">localhost:8000</code>?
          Start it with <code className="font-mono">backend/scripts/run_local.sh</code>.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <ListingHeader listing={listing} />

      {/* Buyer tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {buyers.map((b) => (
          <button
            key={b}
            onClick={() => setActive(b)}
            className={`rounded-full border px-3 py-1 text-sm font-medium transition ${
              active === b
                ? "border-slate-900 bg-slate-900 text-white"
                : "border-slate-300 bg-white text-slate-600 hover:border-slate-400"
            }`}
          >
            {b}
          </button>
        ))}
        <form onSubmit={addBuyer} className="flex items-center gap-1">
          <input
            value={newBuyer}
            onChange={(e) => setNewBuyer(e.target.value)}
            placeholder="add buyer"
            aria-label="New buyer username"
            className="w-28 rounded-full border border-dashed border-slate-300 px-3 py-1 text-sm outline-none focus:border-slate-400"
          />
          <button
            type="submit"
            disabled={!canAdd}
            className="rounded-full border border-slate-300 px-2 py-1 text-sm text-slate-600 hover:border-slate-400 disabled:cursor-not-allowed disabled:opacity-40"
            aria-label="Add buyer"
          >
            +
          </button>
        </form>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_18rem]">
        <BuyerThread key={active} listing={listing} buyer={active} />
        <OffersBoard listingId={listing.id} />
      </div>
    </div>
  );
}
