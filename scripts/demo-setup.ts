/**
 * npm run demo:setup: makes the shared demo account (DEMO_ACCOUNT in src/lib/account-types.ts), confirmed, so it can
 * log in without an email code. Safe to run twice: an existing demo account gets its password set back.
 * Run `npm run db:setup` first. Never prints a key or the database address.
 */
import { accountsReady } from "../src/accounts/config";
import { getAuth, getPool } from "../src/accounts/auth";
import { DEMO_ACCOUNT } from "../src/lib/account-types";

async function main(): Promise<number> {
  if (!accountsReady()) {
    console.error("Accounts are not set up. Put DATABASE_URL, BETTER_AUTH_SECRET and CHATS_KEY in .env.local first.");
    return 1;
  }
  const ctx = await getAuth().$context;
  const hash = await ctx.password.hash(DEMO_ACCOUNT.password);
  const found = await ctx.internalAdapter.findUserByEmail(DEMO_ACCOUNT.email, { includeAccounts: true });

  if (!found) {
    const user = await ctx.internalAdapter.createUser({
      name: DEMO_ACCOUNT.name,
      email: DEMO_ACCOUNT.email,
      emailVerified: true,
    }, { method: "admin" });
    await ctx.internalAdapter.linkAccount({
      userId: user.id,
      providerId: "credential",
      accountId: user.id,
      password: hash,
    });
    console.log(`Made the demo account: ${DEMO_ACCOUNT.email}`);
    return 0;
  }

  await ctx.internalAdapter.updateUser(found.user.id, { emailVerified: true, name: DEMO_ACCOUNT.name });
  const credential = found.accounts.find((account) => account.providerId === "credential");
  if (credential) {
    await ctx.internalAdapter.updatePassword(found.user.id, hash);
  } else {
    await ctx.internalAdapter.linkAccount({ userId: found.user.id, providerId: "credential", accountId: found.user.id, password: hash });
  }
  console.log(`The demo account is ready: ${DEMO_ACCOUNT.email}`);
  return 0;
}

main()
  .catch((error: unknown) => {
    const { name } = error as Error;
    const code = (error as { code?: unknown })?.code;
    console.error(`Stopped: ${name}${typeof code === "string" ? ` (${code})` : ""}.`);
    return 1;
  })
  .then(async (code) => {
    await getPool().end().catch(() => {});
    process.exit(code);
  });
