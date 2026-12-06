import type { Request, Response, NextFunction } from "express";
import { z } from "zod";

import { submitApplication } from "../services/whitelist.service.js";

const applicationSchema = z.strictObject({
  characterName: z.string().trim().min(3).max(50),
  backstory: z.string().trim().min(50).max(3000),
  experience: z.string().trim().min(10).max(1000)
});

// POST /api/whitelist/applications
export const createApplication = async (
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

    const parsed = applicationSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid application.",
        fields: parsed.error.issues.map(issue => issue.path.join("."))
      });
      return;
    }

    const application = await submitApplication(userId, parsed.data);

    if (!application) {
      res.status(409).json({
        success: false,
        message: "You already have a pending or approved application."
      });
      return;
    }

    res.status(201).json({ success: true, application });
  } catch (error) {
    next(error);
  }
};