import type { Request, Response, NextFunction } from "express";
import mongoose from "mongoose";
import { z } from "zod";

import {
  ASSIGNABLE_ROLES,
  changePlayerRole,
  listPlayers
} from "../services/player.service.js";
import { getPlayerHistory } from "../services/player-history.service.js";

// GET /api/players
export const getPlayers = async (
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const players = await listPlayers();

    res.set("Cache-Control", "no-store");
    res.status(200).json({ success: true, players });
  } catch (error) {
    next(error);
  }
};

const roleSchema = z.strictObject({
  role: z.enum(ASSIGNABLE_ROLES)
});

// PATCH /api/players/:id/role
export const updatePlayerRole = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const actorId = req.user?.id;

    if (!actorId) {
      res.status(401).json({ success: false, message: "Authentication required" });
      return;
    }

    const parsed = roleSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Invalid role." });
      return;
    }

    const playerId = String(req.params.id);

    if (playerId === actorId) {
      res.status(403).json({
        success: false,
        message: "You cannot change your own role."
      });
      return;
    }

    const result = await changePlayerRole(playerId, parsed.data.role, actorId);

    if (result === "not_owner") {
      res.status(403).json({
        success: false,
        message: "Only the Owner can change roles."
      });
      return;
    }

    if (result === "not_found") {
      res.status(404).json({ success: false, message: "Player not found." });
      return;
    }

    if (result === "protected") {
      res.status(403).json({
        success: false,
        message: "An Owner's role cannot be changed."
      });
      return;
    }

    res.status(200).json({ success: true, role: parsed.data.role });
  } catch (error) {
    next(error);
  }
};

// GET /api/players/:id/history  (Players:View; each section also needs its own View permission)
export const getHistory = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const viewerId = req.user?.id;

    if (!viewerId) {
      res.status(401).json({ success: false, message: "Authentication required" });
      return;
    }

    const playerId = String(req.params.id);

    if (!mongoose.isValidObjectId(playerId)) {
      res.status(400).json({ success: false, message: "Invalid player id." });
      return;
    }

    const history = await getPlayerHistory(playerId, viewerId);

    if (!history) {
      res.status(404).json({ success: false, message: "Player not found." });
      return;
    }

    res.set("Cache-Control", "no-store");
    res.status(200).json({ success: true, history });
  } catch (error) {
    next(error);
  }
};
