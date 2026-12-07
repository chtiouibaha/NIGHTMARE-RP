import type { Request, Response, NextFunction } from "express";
import { timingSafeEqual } from "node:crypto";

import { buildDiscordAuthorizationUrl } from "../config/discord.js";
import {
  createOAuthState,
  consumeOAuthState
} from "../services/oauth-state.service.js";

import {
  getOAuthStateCookie,
  setOAuthStateCookie,
  clearOAuthStateCookie
} from "../utils/oauth-cookie.js";

import {
  setAccessTokenCookie
} from "../utils/auth-cookie.js";

import {
  getDiscordUserFromCode
} from "../services/discord-oauth.service.js";

import {
  findOrCreateDiscordUser
} from "../services/auth.service.js";

import {
  createAccessToken
} from "../services/token.service.js";

import {
  redirectLoginFailure,
  redirectLoginSuccess
} from "../utils/auth-redirect.js";

const safeCompare = (
  first: string,
  second: string
): boolean => {
  const firstBuffer = Buffer.from(first);
  const secondBuffer = Buffer.from(second);

  if (firstBuffer.length !== secondBuffer.length) {
    return false;
  }

  return timingSafeEqual(firstBuffer, secondBuffer);
};

const getSingleQueryParam = (
  req: Request,
  name: string
): string | null | undefined => {
  const url = new URL(
    req.originalUrl,
    "http://localhost"
  );

  const values = url.searchParams.getAll(name);

  if (values.length > 1) {
    return undefined;
  }

  return values[0] ?? null;
};

// GET /api/auth/discord
export const startDiscordLogin = async (
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const state = await createOAuthState();

    setOAuthStateCookie(res, state);

    const authorizationUrl =
      buildDiscordAuthorizationUrl(state);

    res.redirect(302, authorizationUrl);
  } catch (error) {
    next(error);
  }
};

// GET /api/auth/discord/callback
// Every outcome is a redirect to the site, never a JSON error on the API address.
export const handleDiscordCallback = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const code = getSingleQueryParam(req, "code");
    const state = getSingleQueryParam(req, "state");
    const issuer = getSingleQueryParam(req, "iss");
    const providerError = getSingleQueryParam(req, "error");

    // Reject missing or duplicated parameters.
    if (
      code === undefined ||
      state === undefined ||
      issuer === undefined ||
      providerError === undefined
    ) {
      clearOAuthStateCookie(res);
      redirectLoginFailure(res, "discord_failed");
      return;
    }

    // State must exist and match the browser cookie.
    const stateCookie = getOAuthStateCookie(req);

    if (
      !state ||
      !stateCookie ||
      !safeCompare(state, stateCookie)
    ) {
      clearOAuthStateCookie(res);
      redirectLoginFailure(res, "invalid_state");
      return;
    }

    // Consume state once, preventing callback replay.
    const validState = await consumeOAuthState(state);

    clearOAuthStateCookie(res);

    if (!validState) {
      redirectLoginFailure(res, "invalid_state");
      return;
    }

    // Verify Discord is the authorization server.
    if (issuer !== "https://discord.com") {
      redirectLoginFailure(res, "invalid_issuer");
      return;
    }

    // Handle user cancellation or provider errors.
    if (providerError) {
      redirectLoginFailure(res, "discord_denied");
      return;
    }

    if (!code) {
      redirectLoginFailure(res, "discord_failed");
      return;
    }

    // Exchange the code and retrieve the Discord account.
    const discordUser =
      await getDiscordUserFromCode(code);

    // Find or create the NIGHTMARE RP account.
    const user =
      await findOrCreateDiscordUser(discordUser);

    // Do not create sessions for inactive accounts.
    if (user.accountStatus !== "active") {
      redirectLoginFailure(res, "account_inactive");
      return;
    }

    // Create the backend access token.
    const accessToken = createAccessToken(user.id);

    // Store it in an HttpOnly cookie.
    setAccessTokenCookie(res, accessToken);

    // Redirect without exposing the token in the URL.
    redirectLoginSuccess(res);

  } catch (error) {
    clearOAuthStateCookie(res);

    // Log only the error name and message: never the URL, the OAuth code,
    // the state, tokens or cookies.
    const { name, message } =
      error instanceof Error
        ? error
        : { name: "UnknownError", message: "A non-error value was thrown." };

    console.error(`Discord login callback failed: ${name}: ${message}`);

    redirectLoginFailure(res, "discord_failed");
  }
};