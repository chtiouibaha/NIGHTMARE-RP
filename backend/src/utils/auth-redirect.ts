import type { Response } from "express";

import { getFrontendOrigin } from "../config/env.js";

// The only failure values the backend ever puts in /login?auth=...
// The login page knows each one; it never shows the raw value.
export const LOGIN_FAILURES = [
  "discord_denied",
  "discord_failed",
  "invalid_state",
  "invalid_issuer",
  "account_inactive",
  "too_many_attempts"
] as const;

export type LoginFailure = (typeof LOGIN_FAILURES)[number];

// A failed Discord login goes back to the login page, which shows the message.
export const redirectLoginFailure = (
  res: Response,
  result: LoginFailure
): void => {
  const redirectUrl = new URL("/login", getFrontendOrigin());

  redirectUrl.searchParams.set("auth", result);

  res.redirect(302, redirectUrl.toString());
};

// A successful login goes to the home page, as before (/?auth=success).
export const redirectLoginSuccess = (res: Response): void => {
  const redirectUrl = new URL("/", getFrontendOrigin());

  redirectUrl.searchParams.set("auth", "success");

  res.redirect(302, redirectUrl.toString());
};
