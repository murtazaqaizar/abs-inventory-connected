import { listStorefrontProducts, storefrontKeyOk, unauthorized } from "@/lib/storefront";

// Products live on the website. Called by the storefront's server only.
export async function GET(req: Request) {
  if (!storefrontKeyOk(req)) return unauthorized();
  const products = await listStorefrontProducts();
  return Response.json({ products }, { headers: { "Cache-Control": "no-store" } });
}
