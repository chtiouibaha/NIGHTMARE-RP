import { Router } from "express";

import { createApplication } from "../controllers/whitelist.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";
import { requireTrustedOrigin } from "../middleware/origin.middleware.js";

const router = Router();

// Submit a whitelist application.
router.post("/applications", requireTrustedOrigin, authenticate, createApplication);

export default router;