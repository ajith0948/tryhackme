"use client";

import { AboutPage, LOGIN_CARD_ID, type AboutPageProps } from "@/components/about/about-page";
import { LoginCard, type LoginCardProps } from "@/components/account/login-card";

export { LOGIN_CARD_ID };

/** The About page with the login card in it. app-shell.tsx downloads this file after the review page is ready. */
export function About(props: LoginCardProps & Omit<AboutPageProps, "loginCard">) {
  const { methods, account, saveProblem, saveNow, accountsOn, redisOn, onStart, onHow } = props;
  return (
    <AboutPage
      loginCard={
        <LoginCard methods={methods} account={account} saveProblem={saveProblem} saveNow={saveNow} onStart={onStart} />
      }
      accountsOn={accountsOn}
      redisOn={redisOn}
      onStart={onStart}
      onHow={onHow}
    />
  );
}
