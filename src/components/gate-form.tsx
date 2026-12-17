"use client";

import { useState, type FormEvent } from "react";

export function GateForm({
  slug,
  initialError,
}: {
  slug: string;
  initialError: string | null;
}) {
  const [error, setError] = useState(initialError);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const email = String(new FormData(form).get("email") ?? "");
    setPending(true);
    setError(null);
    try {
      const res = await fetch("/api/unlock", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({ slug, email }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Couldn’t open this sample.");
        setPending(false);
        return;
      }
      window.location.assign(`/for/${slug}`);
    } catch {
      setError("Couldn’t reach the server. Try again.");
      setPending(false);
    }
  }

  return (
    <form className="gate-form" action="/api/unlock" method="post" onSubmit={onSubmit}>
      <input type="hidden" name="slug" value={slug} />
      <label htmlFor="work-email">Work email</label>
      <div className="gate-row">
        <input
          id="work-email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoFocus
          required
          placeholder="name@company.com"
          disabled={pending}
        />
        <button type="submit" disabled={pending}>
          {pending ? "Checking" : "View sample"}
        </button>
      </div>
      {error ? (
        <p className="gate-error" role="alert">
          {error}
        </p>
      ) : null}
      <p className="fine">Free inboxes aren’t accepted. Your work email is saved with this open.</p>
    </form>
  );
}
