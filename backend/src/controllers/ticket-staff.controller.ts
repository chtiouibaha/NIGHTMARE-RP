import type { Request, Response, NextFunction } from "express";
import mongoose from "mongoose";
import { z } from "zod";

import { TICKET_CATEGORIES, TICKET_LIMITS } from "../models/Ticket.js";
import { actorRoleOf } from "../services/audit.service.js";
import {
  assignTicket,
  changeTicketStatus,
  closeTicketAsStaff,
  getStaffTicket,
  listStaffTickets,
  replyAsStaff,
  STAFF_TICKETS_MAX_PAGE,
  type StaffTicketError
} from "../services/ticket-staff.service.js";

// Staff side of the support tickets (/api/tickets/manage). The routes check Tickets:Manage
// (the staff-queue gate) and the action's own permission; the service refuses own tickets.

const listSchema = z.strictObject({
  page: z.coerce.number().int().min(1).max(STAFF_TICKETS_MAX_PAGE).default(1),
  status: z.enum(["open", "answered", "closed"]).optional(),
  category: z.enum(TICKET_CATEGORIES).optional(),
  assigned: z.enum(["any", "me", "unassigned"]).default("any")
});
const replySchema = z.strictObject({ message: z.string().trim().min(1).max(TICKET_LIMITS.messageMax) });
// Closing has its own route, so "closed" is not accepted here.
const statusSchema = z.strictObject({ status: z.enum(["open", "answered"]) });
const assignSchema = z.strictObject({
  assigneeId: z.union([z.null(), z.string().refine(value => mongoose.isValidObjectId(value))])
});
const closeSchema = z.strictObject({});

const ERRORS: Record<StaffTicketError, { status: number; message: string }> = {
  not_found: { status: 404, message: "Ticket not found." },
  own_ticket: { status: 403, message: "You cannot handle your own ticket as staff." },
  closed: { status: 409, message: "This ticket is closed." },
  message_limit: { status: 409, message: `This ticket has reached the limit of ${TICKET_LIMITS.messagesPerTicket} messages.` },
  same_status: { status: 409, message: "The ticket already has this status." },
  same_assignee: { status: 409, message: "The ticket is already assigned this way." },
  invalid_assignee: { status: 400, message: "Assign the ticket to an active staff member with Tickets:Manage and Tickets:Reply who is not its author." }
};

const sendError = (res: Response, error: StaffTicketError): void => {
  const { status, message } = ERRORS[error];
  res.status(status).json({ success: false, message });
};

const staffIdOr401 = (req: Request, res: Response): string | null => {
  const staffId = req.user?.id;
  if (!staffId) {
    res.status(401).json({ success: false, message: "Authentication required" });
    return null;
  }
  return staffId;
};

const ticketIdOr400 = (req: Request, res: Response): string | null => {
  const ticketId = String(req.params.id);
  if (!mongoose.isValidObjectId(ticketId)) {
    res.status(400).json({ success: false, message: "Invalid ticket id." });
    return null;
  }
  return ticketId;
};

// GET /api/tickets/manage?page=&status=&category=&assigned=  (Tickets:Manage)
export const getStaffTickets = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const staffId = staffIdOr401(req, res);
    if (!staffId) return;

    const parsed = listSchema.safeParse(req.query ?? {});
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: `Allowed filters: page (1-${STAFF_TICKETS_MAX_PAGE}), status (open, answered, closed), category, assigned (any, me, unassigned).`
      });
      return;
    }

    res.set("Cache-Control", "no-store");
    res.status(200).json({ success: true, ...(await listStaffTickets(staffId, parsed.data)) });
  } catch (error) {
    next(error);
  }
};

// GET /api/tickets/manage/:id  (Tickets:Manage)
export const getStaffTicketById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const staffId = staffIdOr401(req, res);
    if (!staffId) return;
    const ticketId = ticketIdOr400(req, res);
    if (!ticketId) return;

    const ticket = await getStaffTicket(staffId, ticketId);
    if (!ticket) {
      sendError(res, "not_found");
      return;
    }

    res.set("Cache-Control", "no-store");
    res.status(200).json({ success: true, ticket });
  } catch (error) {
    next(error);
  }
};

// POST /api/tickets/manage/:id/replies  (Tickets:Manage + Tickets:Reply)
export const replyStaffTicket = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const staffId = staffIdOr401(req, res);
    if (!staffId) return;
    const ticketId = ticketIdOr400(req, res);
    if (!ticketId) return;

    const parsed = replySchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ success: false, message: `A message of 1-${TICKET_LIMITS.messageMax} characters is required.` });
      return;
    }

    const error = await replyAsStaff(staffId, ticketId, parsed.data.message);
    if (error) {
      sendError(res, error);
      return;
    }
    res.status(201).json({ success: true });
  } catch (error) {
    next(error);
  }
};

// PATCH /api/tickets/manage/:id/status  (Tickets:Manage + Tickets:Change Status)
export const setStaffTicketStatus = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const staffId = staffIdOr401(req, res);
    if (!staffId) return;
    const ticketId = ticketIdOr400(req, res);
    if (!ticketId) return;

    const parsed = statusSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Status must be open or answered. Use close to close a ticket." });
      return;
    }

    const error = await changeTicketStatus(staffId, await actorRoleOf(staffId), ticketId, parsed.data.status);
    if (error) {
      sendError(res, error);
      return;
    }
    res.status(200).json({ success: true });
  } catch (error) {
    next(error);
  }
};

// PATCH /api/tickets/manage/:id/assign  (Tickets:Manage + Tickets:Assign)
export const assignStaffTicket = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const staffId = staffIdOr401(req, res);
    if (!staffId) return;
    const ticketId = ticketIdOr400(req, res);
    if (!ticketId) return;

    const parsed = assignSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "assigneeId must be a user id, or null to unassign." });
      return;
    }

    const error = await assignTicket(staffId, await actorRoleOf(staffId), ticketId, parsed.data.assigneeId);
    if (error) {
      sendError(res, error);
      return;
    }
    res.status(200).json({ success: true });
  } catch (error) {
    next(error);
  }
};

// POST /api/tickets/manage/:id/close  (Tickets:Manage + Tickets:Close)
export const closeStaffTicket = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const staffId = staffIdOr401(req, res);
    if (!staffId) return;
    const ticketId = ticketIdOr400(req, res);
    if (!ticketId) return;

    if (!closeSchema.safeParse(req.body ?? {}).success) {
      res.status(400).json({ success: false, message: "Closing a ticket takes no fields." });
      return;
    }

    const error = await closeTicketAsStaff(staffId, await actorRoleOf(staffId), ticketId);
    if (error) {
      sendError(res, error);
      return;
    }
    res.status(200).json({ success: true });
  } catch (error) {
    next(error);
  }
};
