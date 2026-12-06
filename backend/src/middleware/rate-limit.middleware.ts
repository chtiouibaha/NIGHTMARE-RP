import { rateLimit } from "express-rate-limit";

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
export const loginLimiter = createLimiter(30);
export const applicationLimiter = createLimiter(10);