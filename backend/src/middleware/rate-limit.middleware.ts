import { rateLimit } from "express-rate-limit";

// Each call creates its own counter: two limiters never share their count.
const createLimiter = (limit: number) =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
      success: false,
      message: "Too many requests. Please try again later."
    }
  });

// Per IP address, every 15 minutes.
// The IP is right behind a proxy only when TRUST_PROXY_HOPS is set (see config/env.ts).
export const discordLoginLimiter = createLimiter(30);
export const discordCallbackLimiter = createLimiter(30);
export const applicationLimiter = createLimiter(10);

// Public pages (news, homepage notices): generous, but stops floods.
export const publicLimiter = createLimiter(300);
