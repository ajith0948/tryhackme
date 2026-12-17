"use client";

import { Menu } from "@base-ui/react/menu";
import { ChevronsUpDown, LogOut, Trash2 } from "lucide-react";
import { isDemoEmail, type Account } from "@/lib/account-types";
import { cn } from "@/lib/utils";

interface ProfileMenuProps {
  account: Account;
  onLogOut(): void;
  onDelete(): void;
}

const itemClass =
  "flex min-h-11 cursor-default items-center gap-3 rounded-lg px-3 text-sm font-medium text-ink outline-none data-highlighted:bg-panel";

/** The button at the bottom left of the sidebar. It opens upwards: log out, and delete account. */
export function ProfileMenu({ account, onLogOut, onDelete }: ProfileMenuProps) {
  const { user, loading } = account;
  // The same size as the button, so nothing moves when the answer comes.
  if (loading || !user) return <div aria-hidden="true" className="h-14 w-full rounded-lg bg-muted" />;

  const name = user.name.trim() || user.email;
  const initial = Array.from(name)[0]?.toUpperCase() ?? "?";

  return (
    <Menu.Root>
      <Menu.Trigger
        aria-label={`Your account: ${name}`}
        className="flex min-h-14 w-full items-center gap-3 rounded-lg px-2 py-2 text-left outline-none transition-colors hover:bg-brand-soft focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full bg-ink text-sm font-medium text-white">
          {initial}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium text-ink">{name}</span>
          <span className="block truncate text-xs text-muted-foreground">{user.email}</span>
        </span>
        <ChevronsUpDown aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner side="top" align="start" sideOffset={8} className="z-50">
          <Menu.Popup className="w-[min(18rem,calc(100vw-2rem))] origin-bottom rounded-xl bg-card p-1.5 shadow-lift outline-none">
            <div className="px-3 pt-2 pb-2.5">
              <p className="truncate text-sm font-medium text-ink">{name}</p>
              <p className="truncate text-xs text-muted-foreground">{user.email}</p>
            </div>
            <div role="separator" className="my-1 border-t border-hairline" />
            <Menu.Item onClick={onLogOut} className={itemClass}>
              <LogOut aria-hidden="true" className="size-4 text-muted-foreground" />
              Log out
            </Menu.Item>
            {isDemoEmail(user.email) ? (
              <p className="px-3 py-2 text-xs leading-snug text-muted-foreground">
                This is the shared demo account. Everyone who uses it sees its chats, so don&apos;t paste real client
                messages here.
              </p>
            ) : (
              <Menu.Item onClick={onDelete} className={cn(itemClass, "text-destructive")}>
                <Trash2 aria-hidden="true" className="size-4" />
                Delete account
              </Menu.Item>
            )}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
