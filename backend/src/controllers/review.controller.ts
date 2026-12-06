import type { Request, Response, NextFunction } from "express";

import {
  listPendingApplications,
  reviewApplication,
  type Decision
} from "../services/review.service.js";

// GET /api/whitelist/applications
export const getPendingApplications = async (
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const applications = await listPendingApplications();

    res.set("Cache-Control", "no-store");
    res.status(200).json({ success: true, applications });
  } catch (error) {
    next(error);
  }
};

// POST /api/whitelist/applications/:id/approve and /reject
export const decideApplication =
  (decision: Decision) =>
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const reviewed = await reviewApplication(String(req.params.id), decision);

      if (!reviewed) {
        res.status(404).json({
          success: false,
          message: "No pending application found."
        });
        return;
      }

      res.status(200).json({ success: true, status: decision });
    } catch (error) {
      next(error);
    }
  };