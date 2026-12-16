/** Better Auth's routes under /api/auth. With no keys, get-session says "nobody" and the rest says 503. */
import { getAuth } from "@/accounts/auth";
import { accountsReady } from "@/accounts/config";

const NO_STORE = { "Cache-Control": "no-store" };

function notSetUp(request: Request): Response {
  // The screen asks "who am I?" on every page, so that answer must not be an error.
  if (new URL(request.url).pathname.endsWith("/get-session")) {
    return Response.json(null, { headers: NO_STORE });
  }
  return new Response("Login is being set up. You can use BriefReady without it.", {
    status: 503,
    headers: { ...NO_STORE, "Content-Type": "text/plain; charset=utf-8" },
  });
}

async function handle(request: Request): Promise<Response> {
  if (!accountsReady()) return notSetUp(request);
  try {
    // Made on first use, never at import time, so `next build` works without keys.
    return await getAuth().handler(request);
  } catch {
    return new Response("Something went wrong. Please try again.", {
      status: 500,
      headers: { ...NO_STORE, "Content-Type": "text/plain; charset=utf-8" },
    });
  }
}

export const GET = handle;
export const POST = handle;
export const PATCH = handle;
export const PUT = handle;
export const DELETE = handle;
