/**
 * Liveness probe. Deliberately says nothing about the database: a probe
 * that fails on a brief DB hiccup gets the pod restarted, which does not
 * fix a database. Reachable without a session (see src/proxy.ts).
 */
export const dynamic = "force-dynamic";

export function GET(): Response {
  return Response.json({ status: "ok" });
}
