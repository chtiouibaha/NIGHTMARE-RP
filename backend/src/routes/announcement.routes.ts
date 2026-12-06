import { Router } from "express";

import {
  addAnnouncement,
  editAnnouncement,
  getActive,
  getManage,
  removeAnnouncement
} from "../controllers/announcement.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";
import { requireTrustedOrigin } from "../middleware/origin.middleware.js";
import { requirePermission } from "../middleware/permission.middleware.js";
import { publicLimiter } from "../middleware/rate-limit.middleware.js";

const router = Router();

// Public: notices that are live right now.
router.get("/active", publicLimiter, getActive);

// Staff.
router.get("/manage", authenticate, requirePermission("Announcements", "View"), getManage);

router.post(
  "/",
  requireTrustedOrigin,
  authenticate,
  requirePermission("Announcements", "Create"),
  addAnnouncement
);

router.patch(
  "/:id",
  requireTrustedOrigin,
  authenticate,
  requirePermission("Announcements", "Edit"),
  editAnnouncement
);

router.delete(
  "/:id",
  requireTrustedOrigin,
  authenticate,
  requirePermission("Announcements", "Delete"),
  removeAnnouncement
);

export default router;
