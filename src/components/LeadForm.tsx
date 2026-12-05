"use client";

import { useState } from "react";

type Status = "idle" | "sending" | "done" | "error";

/**
 * Lead capture.
 *
 * Posts to `/api/lead`, which forwards to whatever `LEAD_WEBHOOK_URL` points
 * at. Keeping the destination in an env var rather than a database means the
 * site stays a pure static build on Vercel's free tier and the operator can
 * route leads to email, Slack, Feishu or a CRM without a redeploy.
 */
export function LeadForm({ source }: { source: string }) {
  const [status, setStatus] = useState<Status>("idle");
  const [message, setMessage] = useState("");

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
          source,
        }),
      });

      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error ?? `Request failed with ${response.status}`);
      }

      setStatus("done");
      event.currentTarget.reset();
    } catch (error) {
      setStatus("error");
      setMessage(error instanceof Error ? error.message : "Something went wrong. Try again.");
    }
  }

  if (status === "done") {
    return (
      <div className="rounded-lg border border-accent/40 bg-accent-soft p-5 text-sm text-ink-soft">
        Thanks — that is in. You will get one email when the pack is ready, and nothing else.
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="rounded-lg border border-rule bg-paper-raised p-5">
      <h2 className="font-serif text-lg text-ink">Request the evaluation pack</h2>
      <p className="mt-1 text-sm text-ink-muted">
        The comparison spreadsheet, the pricing worksheets, and a re-run of this research when a
        vendor changes terms. No newsletter, no sequence.
      </p>

      <div className="mt-4 space-y-3">
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-ink">Work email</span>
          <input
            required
            type="email"
            name="email"
            autoComplete="email"
            placeholder="you@company.com"
            className="w-full rounded-md border border-rule bg-paper px-3 py-2 text-ink placeholder:text-ink-muted"
          />
        </label>

        <label className="block text-sm">
          <span className="mb-1 block font-medium text-ink">What are you evaluating?</span>
          <input
            name="context"
            placeholder="e.g. replacing our Copilot seats for a team of 12"
            className="w-full rounded-md border border-rule bg-paper px-3 py-2 text-ink placeholder:text-ink-muted"
          />
        </label>

        <label className="block text-sm">
          <span className="mb-1 block font-medium text-ink">Team size</span>
          <select
            name="teamSize"
            defaultValue=""
            className="w-full rounded-md border border-rule bg-paper px-3 py-2 text-ink"
          >
            <option value="" disabled>
              Select
            </option>
            <option value="1">Just me</option>
            <option value="2-10">2–10</option>
            <option value="11-50">11–50</option>
            <option value="51-200">51–200</option>
            <option value="200+">200+</option>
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
        {status === "sending" ? "Sending…" : "Request the pack"}
      </button>

      <p className="mt-3 text-xs text-ink-muted">
        Stored so we can send you the pack. Not sold, not added to a mailing list.
      </p>
    </form>
  );
}
