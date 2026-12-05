import type { Request, Response, NextFunction } from "express";

import { listPlayers } from "../services/player.service.js";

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