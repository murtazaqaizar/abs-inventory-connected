import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requirePage } from "@/lib/guards";
import { Badge, EmptyState, Panel, PageHeader } from "@/components/ui";
import type { ReviewStatus } from "@/generated/prisma/client";
import { ReviewActions } from "./review-actions";

const TABS: { key: string; label: string; status: ReviewStatus }[] = [
  { key: "waiting", label: "Waiting", status: "PENDING" },
  { key: "published", label: "Published", status: "APPROVED" },
  { key: "hidden", label: "Not published", status: "REJECTED" },
];

export default async function OnlineReviewsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  await requirePage("onlineReviews");
  const sp = await searchParams;
  const tab = TABS.find((t) => t.key === sp.tab) ?? TABS[0];
  const [reviews, counts] = await Promise.all([
    prisma.productReview.findMany({
      where: { status: tab.status },
      orderBy: { createdAt: tab.status === "PENDING" ? "asc" : "desc" },
      take: 100,
      include: { product: { select: { id: true, code: true, name: true, brand: { select: { name: true } } } } },
    }),
    prisma.productReview.groupBy({ by: ["status"], _count: true }),
  ]);
  const countOf = (s: ReviewStatus) => counts.find((c) => c.status === s)?._count ?? 0;

  return (
    <div>
      <PageHeader
        title="Website reviews"
        description="What customers write about products on the website. A review appears on the website only after you publish it."
      />
      <nav aria-label="Review status" className="mb-4 flex flex-wrap gap-2">
        {TABS.map((t) => {
          const active = t.key === tab.key;
          return (
            <Link
              key={t.key}
              href={t.key === "waiting" ? "/online-reviews" : `/online-reviews?tab=${t.key}`}
              aria-current={active ? "page" : undefined}
              className={`rounded-full border px-3.5 py-1.5 text-sm font-medium ${
                active ? "border-accent bg-accent-soft text-accent" : "border-line-strong bg-surface text-ink hover:bg-surface-alt"
              }`}
            >
              {t.label} <span className="font-mono text-ink-muted">{countOf(t.status)}</span>
            </Link>
          );
        })}
      </nav>

      <Panel>
        {reviews.length === 0 ? (
          <EmptyState>{tab.status === "PENDING" ? "No reviews waiting. New ones appear here as customers write them." : "No reviews here."}</EmptyState>
        ) : (
          <ul className="divide-y divide-line">
            {reviews.map((r) => (
              <li key={r.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 max-w-[70ch]">
                  <p className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[15px] text-warn" aria-hidden="true">
                      {"★".repeat(r.rating)}
                      <span className="text-line-strong">{"★".repeat(5 - r.rating)}</span>
                    </span>
                    <span className="sr-only">{r.rating} out of 5 stars.</span>
                    <span className="font-semibold text-ink">{r.title}</span>
                  </p>
                  <p className="mt-1.5 text-[15px] text-ink">{r.body}</p>
                  <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-ink-muted">
                    <span className="font-medium text-ink">
                      {r.author}
                      {r.city ? `, ${r.city}` : ""}
                    </span>
                    <span className="font-mono">
                      {r.createdAt.toLocaleString("en-PK", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Karachi" })}
                    </span>
                    <span>
                      on{" "}
                      <Link href={`/website/${r.product.id}`} className="text-accent underline">
                        {r.product.brand?.name ? `${r.product.brand.name} ` : ""}
                        {r.product.name}
                      </Link>{" "}
                      <span className="font-mono">({r.product.code})</span>
                    </span>
                    {r.verified ? (
                      <Badge tone="green">Bought it · {r.orderRef}</Badge>
                    ) : r.orderRef ? (
                      <Badge tone="amber">Order {r.orderRef} does not include this product</Badge>
                    ) : null}
                  </p>
                </div>
                <ReviewActions id={r.id} status={r.status} />
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
