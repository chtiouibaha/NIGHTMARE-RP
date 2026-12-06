import { Router } from "express";

import { addBan, getBans, removeBan } from "../controllers/ban.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";
import { requireTrustedOrigin } from "../middleware/origin.middleware.js";
import { requirePermission } from "../middleware/permission.middleware.js";

const router = Router();

// List bans (requires Bans:View).
router.get("/", authenticate, requirePermission("Bans", "View"), getBans);

// Ban a player (requires Bans:Manage).
router.post(
  "/",
  requireTrustedOrigin,
  authenticate,
  requirePermission("Bans", "Manage"),
  addBan
);

// Lift a ban (requires Bans:Manage).
router.post(
  "/:id/lift",
  requireTrustedOrigin,
  authenticate,
  requirePermission("Bans", "Manage"),
  removeBan
);

export default router;
