/** The real parts joined into the chats API. The two route files under src/app/api/chats call this. */
import { getPool, getSessionUser } from "@/accounts/auth";
import { createChatRoutes, type ChatRoutes } from "@/accounts/chat-routes";
import { createChatStore } from "@/accounts/chat-store";
import { accountsReady } from "@/accounts/config";
import { hit } from "@/accounts/limiter";

/** 120 requests a minute for each user. */
const LIMIT = { max: 120, windowSeconds: 60 };

/** Our own site: the address in BETTER_AUTH_URL, and the address this request came to. */
function ownOrigins(request: Request): string[] {
  const origins = [new URL(request.url).origin];
  try {
    if (process.env.BETTER_AUTH_URL) origins.push(new URL(process.env.BETTER_AUTH_URL).origin);
  } catch {
    // A bad BETTER_AUTH_URL only means one less allowed origin.
  }
  return origins;
}

let routes: ChatRoutes | null = null;

export function chatRoutes(): ChatRoutes {
  routes ??= createChatRoutes({
    user: getSessionUser,
    store: createChatStore(getPool),
    ready: accountsReady,
    allow: async (userId) => (await hit(`chats:${userId}`, LIMIT)).allowed,
    ownOrigin: ownOrigins,
  });
  return routes;
}
