import { OrderInputError, placeOnlineOrder, storefrontKeyOk, unauthorized } from "@/lib/storefront";

// A customer placed an order on the website. It lands in Online orders as PENDING.
export async function POST(req: Request) {
  if (!storefrontKeyOk(req)) return unauthorized();
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON." }, { status: 400 });
  }
  try {
    const order = await placeOnlineOrder(body);
    return Response.json({ order }, { status: 201 });
  } catch (e) {
    if (e instanceof OrderInputError) return Response.json({ error: e.message }, { status: 422 });
    console.error("storefront order failed", e);
    return Response.json({ error: "Could not place the order." }, { status: 500 });
  }
}
