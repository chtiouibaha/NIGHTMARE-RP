import type { Request, Response, NextFunction } from "express";
import { z } from "zod";

import {
  listApplications,
  reviewApplication,
  isOwnApplication,
  type Decision
} from "../services/review.service.js";

// GET /api/whitelist/applications
export const getApplications = async (
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const applications = await listApplications();

    res.set("Cache-Control", "no-store");
    res.status(200).json({ success: true, applications });
  } catch (error) {
    next(error);
  }
};

const reviewSchema = z.strictObject({
  notes: z.string().trim().max(1000).default("")
});

// POST /api/whitelist/applications/:id/approve and /reject
export const decideApplication =
  (decision: Decision) =>
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const reviewerId = req.user?.id;

      if (!reviewerId) {
        res.status(401).json({ success: false, message: "Authentication required" });
        return;
      }

      const parsed = reviewSchema.safeParse(req.body ?? {});

      if (!parsed.success || (decision === "rejected" && !parsed.data.notes)) {
        res.status(400).json({
          success: false,
          message: "Review notes are required to reject (1000 characters maximum)."
        });
        return;
      }

      if (await isOwnApplication(String(req.params.id), reviewerId)) {
        res.status(403).json({
          success: false,
          message: "You cannot review your own application."
        });
        return;
      }

      const reviewed = await reviewApplication(
        String(req.params.id),
        decision,
        reviewerId,
        parsed.data.notes
      );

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