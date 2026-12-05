import { Router } from "express";

import {
  startDiscordLogin,
  handleDiscordCallback
} from "../controllers/auth.controller.js";

const router = Router();

// Start Discord OAuth login.
router.get("/discord", startDiscordLogin);

// Handle Discord OAuth callback.
router.get("/discord/callback", handleDiscordCallback);

export default router;