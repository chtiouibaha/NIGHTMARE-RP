import { Router } from "express";

import {
  addNews,
  editNews,
  getManageNews,
  getPublicArticle,
  getPublicNews,
  removeNews
} from "../controllers/news.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";
import { requireTrustedOrigin } from "../middleware/origin.middleware.js";
import { requirePermission } from "../middleware/permission.middleware.js";
import { publicLimiter } from "../middleware/rate-limit.middleware.js";

const router = Router();

// Public: published articles only.
router.get("/", publicLimiter, getPublicNews);
router.get("/article/:slug", publicLimiter, getPublicArticle);

// Staff: every article, drafts included.
router.get("/manage", authenticate, requirePermission("News", "View"), getManageNews);

router.post(
  "/",
  requireTrustedOrigin,
  authenticate,
  requirePermission("News", "Create"),
  addNews
);

router.patch(
  "/:id",
  requireTrustedOrigin,
  authenticate,
  requirePermission("News", "Edit"),
  editNews
);

router.delete(
  "/:id",
  requireTrustedOrigin,
  authenticate,
  requirePermission("News", "Delete"),
  removeNews
);

export default router;
