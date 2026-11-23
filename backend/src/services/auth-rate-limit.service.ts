import { createHash } from "node:crypto";
import { prisma } from "../lib/prisma";

const WINDOW_MS = 15 * 60 * 1000;
let operations = 0;

function digest(scope: string, value: string) {
  return createHash("sha256").update(`${scope}:${value}`).digest("hex");
}

/** Atomic fixed-window limiter shared across Railway replicas and restarts. */
export async function consumeAuthLimit(scope: string, value: string, limit: number) {
  const now = new Date();
  const windowEnd = new Date(now.getTime() + WINDOW_MS);
  const rows = await prisma.$queryRaw<Array<{ allowed: boolean; windowEndsAt: Date }>>`
    INSERT INTO "AuthRateLimit" ("key", "count", "windowEndsAt")
    VALUES (${digest(scope, value)}, 1, ${windowEnd})
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "AuthRateLimit"."windowEndsAt" <= ${now} THEN 1 ELSE "AuthRateLimit"."count" + 1 END,
      "windowEndsAt" = CASE WHEN "AuthRateLimit"."windowEndsAt" <= ${now} THEN ${windowEnd} ELSE "AuthRateLimit"."windowEndsAt" END
    RETURNING ("count" <= ${limit}) AS allowed, "windowEndsAt"
  `;
  operations++;
  if (operations % 500 === 0) {
    await prisma.$executeRaw`DELETE FROM "AuthRateLimit" WHERE "windowEndsAt" < ${now}`;
  }
  return rows[0] ?? { allowed: false, windowEndsAt: windowEnd };
}
