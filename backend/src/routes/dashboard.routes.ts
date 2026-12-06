import { Router } from "express";

import { getStats } from "../controllers/dashboard.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";
import { requirePermission } from "../middleware/permission.middleware.js";

const router = Router();

// Dashboard numbers (requires Dashboard:View).
router.get("/stats", authenticate, requirePermission("Dashboard", "View"), getStats);

export default router;
