import { PrismaClient } from "@/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

// Prisma 7 (prisma-client generator) uses the query compiler and requires a driver adapter.
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function createClient() {
  const url = process.env.DATABASE_URL;

  // A local scratch database (used by the verification scripts) speaks plain TCP;
  // asking for TLS there just fails the handshake.
  //
  // The parse is wrapped because an unparseable DATABASE_URL used to surface as a
  // bare `TypeError: Invalid URL` during the Vercel build, with the value printed as
  // `[REDACTED]` — a message naming neither the variable nor the problem.
  //
  // Only two mistakes actually reach here, both from pasting into a hosting
  // dashboard: the value copied WITH its surrounding quotation marks, or the `psql`
  // command copied instead of the connection URI. Everything else people worry
  // about — [YOUR-PASSWORD] left in place, an unencoded @ or a space in the
  // password — parses cleanly and fails later at connection time instead.
  let isLocal = false;
  // This clone shares one Supabase project with the standalone storefront; each app
  // lives in its own Postgres schema, named by `?schema=` on DATABASE_URL.
  let schema: string | undefined;
  if (url) {
    try {
      const parsed = new URL(url);
      isLocal = ["localhost", "127.0.0.1", "::1"].includes(parsed.hostname);
      schema = parsed.searchParams.get("schema") ?? undefined;
    } catch {
      throw new Error(
        "DATABASE_URL is not a valid connection URL. It must begin with postgresql:// — " +
          "check that the value was pasted without surrounding quotation marks, and that " +
          "it is the connection URI rather than the psql command."
      );
    }
  }

  // Supabase presents a cert chain node-postgres treats as self-signed; skip chain
  // verification (connection is still TLS-encrypted). Safe for Supabase's managed CA.
  const adapter = new PrismaPg(
    {
    connectionString: url,
    // Each Vercel instance keeps its own pool. The pg default (10) times a few warm
    // instances blows past Supabase pooler limits (EMAXCONNSESSION), so cap it low and
    // let idle connections go quickly.
    max: process.env.NODE_ENV === "production" ? 3 : 10,
    idleTimeoutMillis: 10_000,
    ...(isLocal ? {} : { ssl: { rejectUnauthorized: false } }),
    // Raw SQL ($queryRaw in reports, stock, receivables) does not get the adapter's
    // schema prefix, so the session's search_path must point at the same schema.
    ...(schema ? { options: `-c search_path=${schema},public` } : {}),
    },
    schema ? { schema } : undefined
  );
  return new PrismaClient({
    adapter,
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });
}

export const prisma = globalForPrisma.prisma ?? createClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
