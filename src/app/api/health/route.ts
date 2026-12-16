import { getHealth } from "@/accounts/health";

// Never prerendered at build time: the answer is about right now.
export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  const health = await getHealth();
  return Response.json(health, { status: health.ok ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
