import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requirePage } from "@/lib/guards";
import { getCurrentStock } from "@/lib/stock";
import { formatQtyUnit, unitOf } from "@/lib/qty";
import { previewUrl } from "@/lib/storefront-departments";
import { PageHeader } from "@/components/ui";
import { WebsiteForm } from "./website-form";

export default async function WebsiteProductPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePage("website");
  const { id } = await params;
  const product = await prisma.product.findUnique({
    where: { id },
    include: {
      brand: { select: { name: true } },
      category: { select: { unit: { select: { name: true, short: true, decimals: true } } } },
    },
  });
  if (!product) notFound();
  const stock = await getCurrentStock(product.id);
  const label = `${product.brand?.name ?? ""} ${product.name}`.trim();
  const site = process.env.STOREFRONT_PUBLIC_URL;
  const liveUrl = product.isOnline && product.storefrontSlug && site ? `${site.replace(/\/$/, "")}/products/${product.storefrontSlug}` : null;

  return (
    <div>
      <PageHeader
        title={`Website: ${label}`}
        description={`${product.code}${product.model ? ` · ${product.model}` : ""} · ${formatQtyUnit(stock, unitOf(product))} in stock. The website shows only In stock, Low stock or Out of stock, never the count or your cost.`}
        action={
          <span className="flex flex-wrap gap-4 text-sm">
            {liveUrl && (
              <a href={liveUrl} target="_blank" rel="noreferrer" className="text-accent underline">
                View on website
              </a>
            )}
            <Link href="/website" className="text-accent underline">
              All website products
            </Link>
          </span>
        }
      />
      <WebsiteForm
        previews={product.storefrontImages.map((src) => previewUrl(src, site))}
        initial={{
          id: product.id,
          label,
          model: product.model,
          isOnline: product.isOnline,
          isQuoteOnly: product.isQuoteOnly,
          storefrontFeatured: product.storefrontFeatured,
          storefrontDept: product.storefrontDept,
          storefrontSlug: product.storefrontSlug,
          retailPriceRs: product.retailPricePaisa === null ? null : product.retailPricePaisa / 100,
          compareAtPriceRs: product.compareAtPricePaisa === null ? null : product.compareAtPricePaisa / 100,
          storefrontSummary: product.storefrontSummary,
          storefrontSpecs: product.storefrontSpecs,
          storefrontImages: product.storefrontImages,
        }}
      />
    </div>
  );
}
