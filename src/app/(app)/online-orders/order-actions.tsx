"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui";
import type { OnlineOrderStatus } from "@/generated/prisma/client";
import { makeQuotationFromOnlineOrder, setOnlineOrderStatus } from "./actions";
import { STATUS_LABEL } from "./status";

const VERB: Partial<Record<OnlineOrderStatus, string>> = {
  CONFIRMED: "Mark confirmed",
  READY: "Mark ready for pickup",
  DISPATCHED: "Mark dispatched",
  COMPLETED: "Mark completed",
  CANCELLED: "Cancel order",
};

export function OrderActions({
  orderRef,
  next,
  canQuote,
}: {
  orderRef: string;
  next: OnlineOrderStatus[];
  canQuote: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const run = (fn: () => Promise<{ ok: boolean; error?: string; quotationId?: string }>) =>
    start(async () => {
      setError(null);
      const res = await fn();
      if (!res.ok) setError(res.error ?? "Could not update.");
      else router.refresh();
    });

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        {canQuote && (
          <Button disabled={pending} onClick={() => run(() => makeQuotationFromOnlineOrder(orderRef))}>
            Make quotation
          </Button>
        )}
        {next.map((s) => (
          <Button
            key={s}
            variant={s === "CANCELLED" ? "danger" : canQuote ? "secondary" : "primary"}
            disabled={pending}
            onClick={() => {
              if (s === "CANCELLED" && !window.confirm(`Cancel ${orderRef}? The customer will see it as cancelled.`)) return;
              run(() => setOnlineOrderStatus(orderRef, s));
            }}
          >
            {VERB[s] ?? STATUS_LABEL[s]}
          </Button>
        ))}
      </div>
      {error && <p role="alert" className="text-[14px] text-bad">{error}</p>}
    </div>
  );
}
