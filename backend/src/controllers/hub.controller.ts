import type { Request, Response, NextFunction } from "express";

import { getOwnHub } from "../services/hub.service.js";

// GET /api/players/me/hub  (any active, logged-in account; own data only)
// The id comes only from the login cookie (req.user), never from the URL, query or body.
export const getMyHub = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const userId = req.user?.id;

    if (!userId) {
      res.status(401).json({ success: false, message: "Authentication required" });
      return;
    }

    const hub = await getOwnHub(userId);

    if (!hub) {
      res.status(401).json({ success: false, message: "Authentication required" });
      return;
    }

    res.set("Cache-Control", "no-store");
    res.status(200).json({ success: true, hub });
  } catch (error) {
    next(error);
  }
};
