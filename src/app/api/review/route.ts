import { getSessionUser } from "@/accounts/auth";
import { hit } from "@/accounts/limiter";
import { handleReview } from "@/plug/server";

export const maxDuration = 60;

const NO_STORE = { "Cache-Control": "no-store" };

/** A guest (not logged in) gets fewer reviews than someone with an account, so strangers cannot use up the free AI. */
const GUEST_LIMIT = { max: 10, windowSeconds: 3_600 };

function refuse(status: number, code: string, message: string): Response {
  return Response.json({ error: { code, message } }, { status, headers: NO_STORE });
}

/** On Vercel the visitor cannot set x-vercel-forwarded-for. Elsewhere the first x-forwarded-for address is used. */
function visitor(request: Request): string {
  const header = request.headers.get("x-vercel-forwarded-for") ?? request.headers.get("x-forwarded-for") ?? "";
  return header.split(",")[0].trim() || "unknown";
}

/** Logged in or a guest. A login that cannot be checked (database down) is treated as a guest, never as a dead end. */
export async function POST(request: Request): Promise<Response> {
  let user: { id: string } | null = null;
  try {
    user = await getSessionUser(request);
  } catch {
    user = null;
  }
  if (!user && !(await hit(`guest-review:${visitor(request)}`, GUEST_LIMIT)).allowed) {
    return refuse(
      429,
      "rate_limited",
      "Guests can review 10 messages an hour. Log in, or use the demo account on the login page, to keep going.",
    );
  }
  return handleReview(request);
}
