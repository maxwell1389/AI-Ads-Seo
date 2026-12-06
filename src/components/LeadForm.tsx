"use client";

import { useEffect, useRef, useState } from "react";
import { COPY } from "@/lib/content-copy";
import type { Locale } from "@/lib/i18n";

type Status = "idle" | "sending" | "done" | "error";

/**
 * Lead capture.
 *
 * Posts to `/api/lead`, which forwards to whatever `LEAD_WEBHOOK_URL` points
 * at. Keeping the destination in an env var rather than a database means the
 * site stays a pure static build on Vercel's free tier and the operator can
 * route leads to email, Slack, Feishu or a CRM without a redeploy.
 *
 * All copy comes from `content-copy.ts`. A client component importing that
 * module is safe — it is pure data with no filesystem access, unlike the store.
 */
export function LeadForm({ source, locale }: { source: string; locale: Locale }) {
  const f = COPY[locale].form;
  const [status, setStatus] = useState<Status>("idle");
  const [message, setMessage] = useState("");
  const mountedAt = useRef<number>(Date.now());

  useEffect(() => {
    mountedAt.current = Date.now();
  }, []);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setStatus("sending");
    setMessage("");

    try {
      const response = await fetch("/api/lead", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: String(form.get("email") ?? ""),
          context: String(form.get("context") ?? ""),
          teamSize: String(form.get("teamSize") ?? ""),
          locale,
          source,
          // Honeypot: a field no person sees, so anything in it came from a
          // script walking every input it found. Named to look like a field a
          // bot would helpfully fill.
          company: String(form.get("company") ?? ""),
          elapsedMs: Date.now() - mountedAt.current,
        }),
      });

      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error ?? f.errorFallback);
      }

      setStatus("done");
      event.currentTarget.reset();
    } catch (error) {
      setStatus("error");
      setMessage(error instanceof Error ? error.message : f.errorFallback);
    }
  }

  if (status === "done") {
    return (
      <div className="rounded-lg border border-accent/40 bg-accent-soft p-5 text-sm text-ink-soft">
        {f.done}
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="rounded-lg border border-rule bg-paper-raised p-5">
      <h2 className="font-serif text-lg text-ink">{f.heading}</h2>
      <p className="mt-1 text-sm text-ink-muted">{f.body}</p>

      <div className="mt-4 space-y-3">
        {/* Hidden from people, not from scripts. Kept in the DOM rather than
            display:none because some spam bots skip display:none fields. */}
        <div className="absolute -left-[9999px]" aria-hidden="true">
          <label>
            Company
            <input type="text" name="company" tabIndex={-1} autoComplete="off" />
          </label>
        </div>

        <label className="block text-sm">
          <span className="mb-1 block font-medium text-ink">{f.emailLabel}</span>
          <input
            required
            type="email"
            name="email"
            autoComplete="email"
            placeholder={f.emailPlaceholder}
            className="w-full rounded-md border border-rule bg-paper px-3 py-2 text-ink placeholder:text-ink-muted"
          />
        </label>

        <label className="block text-sm">
          <span className="mb-1 block font-medium text-ink">{f.contextLabel}</span>
          <input
            name="context"
            placeholder={f.contextPlaceholder}
            className="w-full rounded-md border border-rule bg-paper px-3 py-2 text-ink placeholder:text-ink-muted"
          />
        </label>

        <label className="block text-sm">
          <span className="mb-1 block font-medium text-ink">{f.teamLabel}</span>
          <select
            name="teamSize"
            defaultValue=""
            className="w-full rounded-md border border-rule bg-paper px-3 py-2 text-ink"
          >
            <option value="" disabled>
              {f.teamPlaceholder}
            </option>
            {["1", "2-10", "11-50", "51-200", "200+"].map((value, index) => (
              <option key={value} value={value}>
                {f.teamOptions[index]}
              </option>
            ))}
          </select>
        </label>
      </div>

      {status === "error" ? (
        <p role="alert" className="mt-3 text-sm text-caution">
          {message}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={status === "sending"}
        className="mt-4 w-full rounded-md bg-accent px-4 py-2 text-sm font-medium text-paper-raised hover:opacity-90 disabled:opacity-60"
      >
        {status === "sending" ? f.sending : f.submit}
      </button>

      <p className="mt-3 text-xs text-ink-muted">{f.privacy}</p>
    </form>
  );
}
