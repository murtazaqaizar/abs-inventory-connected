import { lookupOnlineOrder, storefrontKeyOk, unauthorized } from "@/lib/storefront";

// Order tracking on the website: reference + phone must both match.
export async function POST(req: Request) {
  if (!storefrontKeyOk(req)) return unauthorized();
  const body = (await req.json().catch(() => ({}))) as { ref?: unknown; phone?: unknown };
  const order = await lookupOnlineOrder(body.ref, body.phone);
  return Response.json({ order }, { headers: { "Cache-Control": "no-store" } });
}
