import { Router } from "express";

import {
  addMyTicket,
  closeMyTicketById,
  getMyTicketById,
  getMyTickets,
  replyMyTicket
} from "../controllers/ticket.controller.js";
import {
  assignStaffTicket,
  closeStaffTicket,
  getStaffTicketById,
  getStaffTickets,
  replyStaffTicket,
  setStaffTicketStatus
} from "../controllers/ticket-staff.controller.js";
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

// Staff side: Tickets:Manage is the staff-queue gate (see every ticket), then each action needs
// its own permission too. Staff never act on their own ticket (403, checked in the service).
const manage = requirePermission("Tickets", "Manage");

// The queue, with filters and 25 per page (Tickets:Manage).
router.get("/manage", authenticate, manage, getStaffTickets);

// One ticket with its messages and authors (Tickets:Manage).
router.get("/manage/:id", authenticate, manage, getStaffTicketById);

// Reply as staff (Tickets:Manage + Tickets:Reply).
router.post(
  "/manage/:id/replies",
  requireTrustedOrigin,
  authenticate,
  manage,
  requirePermission("Tickets", "Reply"),
  replyStaffTicket
);

// Set open or answered; from closed this reopens the ticket (Tickets:Manage + Tickets:Change Status).
router.patch(
  "/manage/:id/status",
  requireTrustedOrigin,
  authenticate,
  manage,
  requirePermission("Tickets", "Change Status"),
  setStaffTicketStatus
);

// Assign to a staff member, or null to unassign (Tickets:Manage + Tickets:Assign).
router.patch(
  "/manage/:id/assign",
  requireTrustedOrigin,
  authenticate,
  manage,
  requirePermission("Tickets", "Assign"),
  assignStaffTicket
);

// Close as staff (Tickets:Manage + Tickets:Close).
router.post(
  "/manage/:id/close",
  requireTrustedOrigin,
  authenticate,
  manage,
  requirePermission("Tickets", "Close"),
  closeStaffTicket
);

export default router;
