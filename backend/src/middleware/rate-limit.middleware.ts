import type { RequestHandler } from "express";
import { rateLimit } from "express-rate-limit";

import { redirectLoginFailure } from "../utils/auth-redirect.js";

// Each call creates its own counter: two limiters never share their count.
// handler (optional) replaces the JSON answer when the limit is reached.
const createLimiter = (limit: number, handler?: RequestHandler) =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
      success: false,
      message: "Too many requests. Please try again later."
    },
    ...(handler ? { handler } : {})
  });

// The Discord login runs in the browser's address bar: send the user back to the login page
// with a message instead of showing JSON on the API address.
const redirectTooManyAttempts: RequestHandler = (_req, res) => {
  redirectLoginFailure(res, "too_many_attempts");
};

// Per IP address, every 15 minutes.
// The IP is right behind a proxy only when TRUST_PROXY_HOPS is set (see config/env.ts).
export const discordLoginLimiter = createLimiter(30, redirectTooManyAttempts);
export const discordCallbackLimiter = createLimiter(30, redirectTooManyAttempts);
export const applicationLimiter = createLimiter(10);

// Public pages (news, homepage notices): generous, but stops floods.
export const publicLimiter = createLimiter(300);

// Per logged-in account, not per IP: one player cannot flood the system, and two players
// (even behind the same IP) never share a count. Place it after authenticate and requirePermission.
// Every request counts, refused ones included. Counts live in memory: a restart resets them,
// so the database caps (open tickets, messages per ticket) still apply.
const createAccountLimiter = (windowMs: number, limit: number) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    keyGenerator: req => `user:${req.user?.id ?? "none"}`,
    message: {
      success: false,
      message: "Too many requests. Please try again later."
    }
  });

// Support tickets: 5 new tickets per hour, 30 replies per 15 minutes, per player.
export const ticketCreateLimiter = createAccountLimiter(60 * 60 * 1000, 5);
export const ticketReplyLimiter = createAccountLimiter(15 * 60 * 1000, 30);
