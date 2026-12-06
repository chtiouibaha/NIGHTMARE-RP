import { Router } from "express";

import {
  addProduct,
  editProduct,
  getManageProducts,
  getPublicProduct,
  getPublicProducts,
  removeProduct
} from "../controllers/shop.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";
import { requireTrustedOrigin } from "../middleware/origin.middleware.js";
import { requirePermission } from "../middleware/permission.middleware.js";
import { publicLimiter } from "../middleware/rate-limit.middleware.js";

const router = Router();

// Public: active products only.
router.get("/products", publicLimiter, getPublicProducts);
router.get("/products/:slug", publicLimiter, getPublicProduct);

// Staff: every product (by default only the Owner can create, edit and delete).
router.get("/manage", authenticate, requirePermission("Shop", "View"), getManageProducts);

router.post(
  "/",
  requireTrustedOrigin,
  authenticate,
  requirePermission("Shop", "Create"),
  addProduct
);

router.patch(
  "/:id",
  requireTrustedOrigin,
  authenticate,
  requirePermission("Shop", "Edit"),
  editProduct
);

router.delete(
  "/:id",
  requireTrustedOrigin,
  authenticate,
  requirePermission("Shop", "Delete"),
  removeProduct
);

export default router;
