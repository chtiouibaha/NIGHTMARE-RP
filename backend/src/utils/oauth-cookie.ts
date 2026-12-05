import type { Request, Response } from "express";

const COOKIE_NAME = "nightmare_oauth_state";
const COOKIE_PATH = "/api/auth/discord";
const COOKIE_MAX_AGE = 10 * 60 * 1000;

const isProduction = process.env.NODE_ENV === "production";

export const setOAuthStateCookie = (
  res: Response,
  state: string
): void => {
  res.cookie(COOKIE_NAME, state, {
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax",
    path: COOKIE_PATH,
    maxAge: COOKIE_MAX_AGE
  });
};

export const getOAuthStateCookie = (
  req: Request
): string | null => {
  const cookieHeader = req.headers.cookie;

  if (!cookieHeader) {
    return null;
  }

  const cookie = cookieHeader
    .split(";")
    .map(value => value.trim())
    .find(value => value.startsWith(`${COOKIE_NAME}=`));

  if (!cookie) {
    return null;
  }

  return cookie.slice(COOKIE_NAME.length + 1) || null;
};

export const clearOAuthStateCookie = (
  res: Response
): void => {
  res.clearCookie(COOKIE_NAME, {
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax",
    path: COOKIE_PATH
  });
};