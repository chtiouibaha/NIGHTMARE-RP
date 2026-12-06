import type { Request, Response, NextFunction } from "express";
import { z } from "zod";

import { createBan, liftBan, listBans } from "../services/ban.service.js";

// GET /api/bans
export const getBans = async (
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const bans = await listBans();

    res.set("Cache-Control", "no-store");
    res.status(200).json({ success: true, bans });
  } catch (error) {
    next(error);
  }
};

const createSchema = z
  .strictObject({
    // A MongoDB id is 24 characters.
    playerId: z.string().trim().min(1).max(24),
    reason: z.string().trim().min(5).max(500),
    type: z.enum(["temporary", "permanent"]),
    days: z.number().int().min(1).max(365).optional()
  })
  .refine(data => (data.type === "temporary") === (data.days !== undefined), {
    message: "Temporary bans need a duration; permanent bans must not have one."
  });

// POST /api/bans
export const addBan = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const moderatorId = req.user?.id;

    if (!moderatorId) {
      res.status(401).json({ success: false, message: "Authentication required" });
      return;
    }

    const parsed = createSchema.safeParse(req.body ?? {});

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message:
          "Reason (5-500 characters) and a valid type are required. Temporary bans need 1-365 days."
      });
      return;
    }

    const { playerId, ...input } = parsed.data;

    if (playerId === moderatorId) {
      res.status(403).json({
        success: false,
        message: "You cannot ban yourself."
      });
      return;
    }

    const result = await createBan(playerId, moderatorId, input);

    if (result === "not_found") {
      res.status(404).json({ success: false, message: "Player not found." });
      return;
    }

    if (result === "protected") {
      res.status(403).json({
        success: false,
        message: "You are not allowed to ban this account."
      });
      return;
    }

    if (result === "already_banned") {
      res.status(409).json({
        success: false,
        message: "This player already has an active ban."
      });
      return;
    }

    res.status(201).json({ success: true });
  } catch (error) {
    next(error);
  }
};

const liftSchema = z.strictObject({
  notes: z.string().trim().max(1000).default("")
});

// POST /api/bans/:id/lift
export const removeBan = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const moderatorId = req.user?.id;

    if (!moderatorId) {
      res.status(401).json({ success: false, message: "Authentication required" });
      return;
    }

    const parsed = liftSchema.safeParse(req.body ?? {});

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Notes can be 1000 characters at most."
      });
      return;
    }

    const lifted = await liftBan(String(req.params.id), moderatorId, parsed.data.notes);

    if (!lifted) {
      res.status(404).json({ success: false, message: "No active ban found." });
      return;
    }

    res.status(200).json({ success: true });
  } catch (error) {
    next(error);
  }
};
