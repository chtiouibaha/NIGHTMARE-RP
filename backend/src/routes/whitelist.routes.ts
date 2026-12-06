import { Router } from "express";

import { createApplication } from "../controllers/whitelist.controller.js";
import {
  getPendingApplications,
  decideApplication
} from "../controllers/review.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";
import { requireTrustedOrigin } from "../middleware/origin.middleware.js";
import { requirePermission } from "../middleware/permission.middleware.js";

const router = Router();

// Submit a whitelist application.
router.post("/applications", requireTrustedOrigin, authenticate, createApplication);

// List pending applications (staff).
router.get(
  "/applications",
  authenticate,
  requirePermission("Whitelist Applications", "View"),
  getPendingApplications
);

// Approve an application (staff).
router.post(
  "/applications/:id/approve",
  requireTrustedOrigin,
  authenticate,
  requirePermission("Whitelist Applications", "Approve"),
  decideApplication("approved")
);

// Reject an application (staff).
router.post(
  "/applications/:id/reject",
  requireTrustedOrigin,
  authenticate,
  requirePermission("Whitelist Applications", "Reject"),
  decideApplication("rejected")
);

export default router;