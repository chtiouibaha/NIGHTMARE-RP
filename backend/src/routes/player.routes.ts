import { Router } from "express";

import { getPlayers } from "../controllers/player.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";
import { requirePermission } from "../middleware/permission.middleware.js";

const router = Router();

// List players (requires Players:View).
router.get("/", authenticate, requirePermission("Players", "View"), getPlayers);

export default router;