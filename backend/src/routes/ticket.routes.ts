import { Router } from "express";

import {
  addMyTicket,
  closeMyTicketById,
  getMyTicketById,
  getMyTickets,
  replyMyTicket
} from "../controllers/ticket.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";
import { requireTrustedOrigin } from "../middleware/origin.middleware.js";
import { requirePermission } from "../middleware/permission.middleware.js";
import { ticketCreateLimiter, ticketReplyLimiter } from "../middleware/rate-limit.middleware.js";

const router = Router();

// Player side: your own tickets only (the owner always comes from the login cookie).

// List your tickets (Tickets:View).
router.get("/mine", authenticate, requirePermission("Tickets", "View"), getMyTickets);

// Read one of your tickets (Tickets:View); another player's ticket is "not found".
router.get("/mine/:id", authenticate, requirePermission("Tickets", "View"), getMyTicketById);

// Open a ticket (Tickets:Create; 5 per hour per player).
router.post(
  "/mine",
  requireTrustedOrigin,
  authenticate,
  requirePermission("Tickets", "Create"),
  ticketCreateLimiter,
  addMyTicket
);

// Reply to your open ticket (Tickets:Reply; 30 per 15 minutes per player).
router.post(
  "/mine/:id/replies",
  requireTrustedOrigin,
  authenticate,
  requirePermission("Tickets", "Reply"),
  ticketReplyLimiter,
  replyMyTicket
);

// Close your ticket (Tickets:Close).
router.post(
  "/mine/:id/close",
  requireTrustedOrigin,
  authenticate,
  requirePermission("Tickets", "Close"),
  closeMyTicketById
);

export default router;
