import { Router } from "express";

import { getAuditLogs } from "../controllers/audit.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";
import { requirePermission } from "../middleware/permission.middleware.js";

const router = Router();

// Read the journal (requires Audit Logs:View).
// There is no POST, PATCH or DELETE on purpose: entries are written by the
// services themselves and can never be changed or removed from the site.
router.get("/", authenticate, requirePermission("Audit Logs", "View"), getAuditLogs);

export default router;
