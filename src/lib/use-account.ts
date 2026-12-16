"use client";

import { useEffect, useState } from "react";
import type { Account } from "@/lib/account-types";
import { usePart } from "@/lib/use-part";

const loadClient = () => import("@/lib/account-client");

const nothing = () => {};
/** Login is not switched on: everyone is a guest, and the server is never asked. */
const GUEST: Account = { user: null, loading: false, refresh: nothing };
/** The same before the first answer, here and on the server. */
const WAITING: Account = { user: null, loading: true, refresh: nothing };

/** Who is logged in. Called once, in app-shell.tsx, which passes the answer down. */
export function useAccount(loginOn: boolean): Account {
  const [account, setAccount] = useState<Account>(loginOn ? WAITING : GUEST);
  const client = usePart(loginOn, loadClient);
  useEffect(() => client?.watchAccount(setAccount), [client]);
  return account;
}
