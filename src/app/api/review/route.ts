import { getSessionUser } from "@/accounts/auth";
import { handleReview } from "@/plug/server";

export const maxDuration = 60;

const NO_STORE = { "Cache-Control": "no-store" };

function refuse(status: number, message: string): Response {
  return Response.json({ error: { code: "bad_request", message } }, { status, headers: NO_STORE });
}

/** Only people who are logged in can use the AI. */
export async function POST(request: Request): Promise<Response> {
  let user: { id: string } | null;
  try {
    user = await getSessionUser(request);
  } catch {
    return refuse(503, "We couldn't check your login. Please try again.");
  }
  if (!user) return refuse(401, "Please log in to use BriefReady.");
  return handleReview(request);
}
