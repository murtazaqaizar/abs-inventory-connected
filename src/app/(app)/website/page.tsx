import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requirePage } from "@/lib/guards";
import { getStockMap } from "@/lib/stock";
import { formatPKR } from "@/lib/money";
import { formatQtyUnit, unitOf } from "@/lib/qty";
import { departmentName, previewUrl } from "@/lib/storefront-departments";
import { Badge, EmptyState, Panel, PageHeader, rowClass, tableClass, tdClass, tdNumClass, thClass, thNumClass } from "@/components/ui";
import { SearchBar } from "@/components/list-controls";
import type { Prisma } from "@/generated/prisma/client";
import { OnlineToggle } from "./online-toggle";

const TABS = [
  { key: "on", label: "On the website" },
  { key: "off", label: "Not listed" },
  { key: "all", label: "All products" },
] as const;

export default async function WebsitePage({ searchParams }: { searchParams: Promise<{ tab?: string; q?: string }> }) {
  await requirePage("website");
  const sp = await searchParams;
  const tab = TABS.find((t) => t.key === sp.tab)?.key ?? "on";
  const q = sp.q?.trim();

  const base: Prisma.ProductWhereInput = { active: true };
  if (q) {
    base.OR = [
      { name: { contains: q, mode: "insensitive" } },
      { code: { contains: q, mode: "insensitive" } },
      { model: { contains: q, mode: "insensitive" } },
      { brand: { name: { contains: q, mode: "insensitive" } } },
    ];
  }
  const where: Prisma.ProductWhereInput = tab === "all" ? base : { ...base, isOnline: tab === "on" };

  const [products, onCount, allCount] = await Promise.all([
    prisma.product.findMany({
      where,
      orderBy: [{ isOnline: "desc" }, { storefrontDept: "asc" }, { code: "asc" }],
      take: 300,
      select: {
        id: true,
        code: true,
        name: true,
        model: true,
        isOnline: true,
        isQuoteOnly: true,
        retailPricePaisa: true,
        compareAtPricePaisa: true,
        storefrontDept: true,
        storefrontFeatured: true,
        storefrontImages: true,
        brand: { select: { name: true } },
        category: { select: { unit: { select: { name: true, short: true, decimals: true } } } },
      },
    }),
    prisma.product.count({ where: { ...base, isOnline: true } }),
    prisma.product.count({ where: base }),
  ]);
  const stock = await getStockMap(products.map((p) => p.id));
  const site = process.env.STOREFRONT_PUBLIC_URL;
  const counts = { on: onCount, off: allCount - onCount, all: allCount };
  const href = (key: string) => {
    const params = new URLSearchParams();
    if (key !== "on") params.set("tab", key);
    if (q) params.set("q", q);
    const s = params.toString();
    return s ? `/website?${s}` : "/website";
  };

  return (
    <div>
      <PageHeader
        title="Website"
        description="Choose which products show on the website and what customers see: price, photos and description. Stock and cost stay here; the website only shows In stock, Low stock or Out of stock."
      />
      <nav aria-label="Website filter" className="mb-4 flex flex-wrap gap-2">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={href(t.key)}
            aria-current={t.key === tab ? "page" : undefined}
            className={`rounded-full border px-3.5 py-1.5 text-sm font-medium ${
              t.key === tab ? "border-accent bg-accent-soft text-accent" : "border-line-strong bg-surface text-ink hover:bg-surface-alt"
            }`}
          >
            {t.label} <span className="font-mono text-ink-muted">{counts[t.key]}</span>
          </Link>
        ))}
      </nav>

      <Panel>
        <SearchBar action="/website" q={q} placeholder="Name, code, model or brand">
          {tab !== "on" && <input type="hidden" name="tab" value={tab} />}
        </SearchBar>
        {products.length === 0 ? (
          <EmptyState>{q ? "No products match. Try clearing the search." : tab === "on" ? "Nothing is on the website yet." : "No products here."}</EmptyState>
        ) : (
          <div className="tablewrap">
            <table className={tableClass}>
              <thead>
                <tr>
                  <th className={thClass}>Product</th>
                  <th className={thClass}>Website department</th>
                  <th className={thNumClass}>In stock</th>
                  <th className={thNumClass}>Website price</th>
                  <th className={thClass}>Listing</th>
                  <th className={thClass} />
                </tr>
              </thead>
              <tbody>
                {products.map((p) => {
                  const label = `${p.brand?.name ?? ""} ${p.name}`.trim();
                  const qty = stock.get(p.id) ?? 0;
                  const thumb = previewUrl(p.storefrontImages[0], site);
                  return (
                    <tr key={p.id} className={rowClass}>
                      <td className={tdClass} data-label="Product">
                        <span className="flex items-center gap-3">
                          {thumb ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={thumb} alt="" className="h-10 w-10 shrink-0 rounded-chip border border-line object-cover" />
                          ) : null}
                          <span>
                            {label}
                            <span className="block font-mono text-[13px] text-ink-muted">
                              {p.code}
                              {p.model ? ` · ${p.model}` : ""}
                            </span>
                          </span>
                        </span>
                      </td>
                      <td className={tdClass} data-label="Department">
                        {departmentName(p.storefrontDept) ?? <span className="text-ink-faint">Not set</span>}
                        {p.storefrontFeatured && (
                          <span className="ml-2">
                            <Badge>Featured</Badge>
                          </span>
                        )}
                      </td>
                      <td className={tdNumClass} data-label="In stock">
                        <span className={qty <= 0 ? "text-bad" : undefined}>{formatQtyUnit(qty, unitOf(p))}</span>
                      </td>
                      <td className={tdNumClass} data-label="Website price">
                        {p.isQuoteOnly ? (
                          <span className="font-sans text-ink-muted">Quote only</span>
                        ) : p.retailPricePaisa ? (
                          <>
                            {formatPKR(p.retailPricePaisa)}
                            {p.compareAtPricePaisa ? (
                              <span className="block text-[13px] text-ink-muted line-through">{formatPKR(p.compareAtPricePaisa)}</span>
                            ) : null}
                          </>
                        ) : (
                          <span className="font-sans text-ink-faint">Not set</span>
                        )}
                      </td>
                      <td className={tdClass} data-label="Listing">
                        <OnlineToggle productId={p.id} online={p.isOnline} label={label} />
                      </td>
                      <td className={tdClass}>
                        <Link href={`/website/${p.id}`} className="text-accent underline">
                          Edit<span className="sr-only"> website details for {label}</span>
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
