import type { Request, Response, NextFunction } from "express";

import { getPublicProfile } from "../services/user.service.js";

// GET /api/auth/me
export const getCurrentUser = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const userId = req.user?.id;
    const user = userId ? await getPublicProfile(userId) : null;

    if (!user) {
      res.status(401).json({
        success: false,
        message: "Authentication required"
      });
      return;
    }

    res.set("Cache-Control", "no-store");
    res.status(200).json({ success: true, user });
  } catch (error) {
    next(error);
  }
};