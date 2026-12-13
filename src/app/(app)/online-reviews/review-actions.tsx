"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui";
import type { ReviewStatus } from "@/generated/prisma/client";
import { setReviewStatus } from "./actions";

export function ReviewActions({ id, status }: { id: string; status: ReviewStatus }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (next: ReviewStatus) =>
    start(async () => {
      setError(null);
      const res = await setReviewStatus(id, next);
      if (!res.ok) setError(res.error);
      else router.refresh();
    });
  return (
    <div className="flex flex-col items-start gap-2">
      <div className="flex flex-wrap gap-2">
        {status !== "APPROVED" && (
          <Button disabled={pending} onClick={() => run("APPROVED")}>
            Publish
          </Button>
        )}
        {status !== "REJECTED" && (
          <Button variant="secondary" disabled={pending} onClick={() => run("REJECTED")}>
            {status === "APPROVED" ? "Take down" : "Don't publish"}
          </Button>
        )}
        {status === "REJECTED" && (
          <Button variant="quiet" disabled={pending} onClick={() => run("PENDING")}>
            Back to waiting
          </Button>
        )}
      </div>
      {error && (
        <p role="alert" className="text-[14px] text-bad">
          {error}
        </p>
      )}
    </div>
  );
}
