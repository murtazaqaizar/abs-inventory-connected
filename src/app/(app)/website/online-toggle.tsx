"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setProductOnline } from "./actions";

export function OnlineToggle({ productId, online, label }: { productId: string; online: boolean; label: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex flex-col items-start gap-1">
      <button
        type="button"
        role="switch"
        aria-checked={online}
        aria-label={`${label} on the website`}
        disabled={pending}
        onClick={() =>
          start(async () => {
            setError(null);
            const res = await setProductOnline(productId, !online);
            if (!res.ok) setError(res.error);
            else router.refresh();
          })
        }
        className={`inline-flex h-[34px] items-center gap-2 rounded-full border px-3 text-sm font-semibold transition-colors duration-[140ms] focus-visible:outline-none focus-visible:shadow-[0_0_0_3px_var(--color-accent-soft)] disabled:opacity-45 ${
          online ? "border-transparent bg-ok-soft text-ok" : "border-line-strong bg-surface text-ink-muted hover:bg-surface-alt"
        }`}
      >
        <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-full ${online ? "bg-ok" : "bg-ink-faint"}`} />
        {pending ? "Saving…" : online ? "On website" : "Not listed"}
      </button>
      {error && (
        <span role="alert" className="max-w-[260px] text-[13px] text-bad">
          {error}
        </span>
      )}
    </div>
  );
}
