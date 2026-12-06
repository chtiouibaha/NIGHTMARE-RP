import type { Request, Response, NextFunction } from "express";

import { getDashboardStats } from "../services/dashboard.service.js";

// GET /api/dashboard/stats
export const getStats = async (
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const stats = await getDashboardStats();

    res.set("Cache-Control", "no-store");
    res.status(200).json({ success: true, stats });
  } catch (error) {
    next(error);
  }
};
