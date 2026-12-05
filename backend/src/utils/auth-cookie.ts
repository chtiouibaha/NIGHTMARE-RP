import type { Request, Response } from "express";

const COOKIE_NAME = "nightmare_access_token";
const COOKIE_PATH = "/api";
const COOKIE_MAX_AGE = 15 * 60 * 1000;

const isProduction = process.env.NODE_ENV === "production";

const cookieOptions = {
  httpOnly: true,
  secure: isProduction,
  sameSite: "lax" as const,
  path: COOKIE_PATH
};

export const setAccessTokenCookie = (
  res: Response,
  token: string
): void => {
  res.cookie(COOKIE_NAME, token, {
    ...cookieOptions,
    maxAge: COOKIE_MAX_AGE
  });
};

export const getAccessTokenCookie = (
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

  try {
    return decodeURIComponent(
      cookie.slice(COOKIE_NAME.length + 1)
    ) || null;
  } catch {
    return null;
  }
};

export const clearAccessTokenCookie = (
  res: Response
): void => {
  res.clearCookie(COOKIE_NAME, cookieOptions);
};