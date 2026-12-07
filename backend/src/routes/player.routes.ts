import { Router } from "express";

import {
  getHistory,
  getPlayers,
  updatePlayerRole
} from "../controllers/player.controller.js";
import { getMyHub } from "../controllers/hub.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";
import { requireTrustedOrigin } from "../middleware/origin.middleware.js";
import { requirePermission } from "../middleware/permission.middleware.js";

const router = Router();

// List players (requires Players:View).
router.get("/", authenticate, requirePermission("Players", "View"), getPlayers);

// Your own hub: account, latest application and latest ban (any active account; own data only).
// Declared before the /:id routes.
router.get("/me/hub", authenticate, getMyHub);

// One player's applications, bans and audit events (requires Players:View; each section its own View permission).
router.get("/:id/history", authenticate, requirePermission("Players", "View"), getHistory);

// Change a player's role (Owner only: Roles & Permissions:Manage).
router.patch(
  "/:id/role",
  requireTrustedOrigin,
  authenticate,
  requirePermission("Roles & Permissions", "Manage"),
  updatePlayerRole
);

export default router;