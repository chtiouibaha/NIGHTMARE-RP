import { Router } from "express";
import { loginLimiter } from "../middleware/rate-limit.middleware.js";

import {
  startDiscordLogin,
  handleDiscordCallback
} from "../controllers/auth.controller.js";
import { getCurrentUser } from "../controllers/user.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";
import { requireTrustedOrigin } from "../middleware/origin.middleware.js";
import { logout } from "../controllers/session.controller.js";

const router = Router();

// Start Discord OAuth login.
router.get("/discord", loginLimiter, startDiscordLogin);

// Handle Discord OAuth callback.
router.get("/discord/callback", loginLimiter, handleDiscordCallback);

// Return the logged-in user's profile.
router.get("/me", authenticate, getCurrentUser);

// Clear the access-token cookie.
router.post("/logout", requireTrustedOrigin, logout);

export default router;