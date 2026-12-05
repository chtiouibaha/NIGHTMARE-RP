import type { Request, Response } from "express";

import { clearAccessTokenCookie } from "../utils/auth-cookie.js";

// POST /api/auth/logout
export const logout = (_req: Request, res: Response): void => {
  clearAccessTokenCookie(res);

  res.status(200).json({
    success: true,
    message: "Logged out."
  });
};