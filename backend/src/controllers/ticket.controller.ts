import type { Request, Response, NextFunction } from "express";
import mongoose from "mongoose";
import { z } from "zod";

import { TICKET_CATEGORIES, TICKET_LIMITS } from "../models/Ticket.js";
import {
  closeMyTicket,
  createMyTicket,
  getMyTicket,
  listMyTickets,
  MY_TICKETS_MAX_PAGE,
  replyToMyTicket,
  type TicketWriteError
} from "../services/ticket.service.js";

// Player side of the support tickets: only the player's own tickets.
// The player id always comes from the login cookie (req.user), never from the URL or the body.

const listSchema = z.strictObject({
  page: z.coerce.number().int().min(1).max(MY_TICKETS_MAX_PAGE).default(1)
});

const createSchema = z.strictObject({
  subject: z.string().trim().min(TICKET_LIMITS.subjectMin).max(TICKET_LIMITS.subjectMax),
  category: z.enum(TICKET_CATEGORIES),
  message: z.string().trim().min(TICKET_LIMITS.firstMessageMin).max(TICKET_LIMITS.messageMax)
});

const replySchema = z.strictObject({
  message: z.string().trim().min(1).max(TICKET_LIMITS.messageMax)
});

const closeSchema = z.strictObject({});

const WRITE_ERRORS: Record<TicketWriteError, { status: number; message: string }> = {
  not_found: { status: 404, message: "Ticket not found." },
  closed: { status: 409, message: "This ticket is closed." },
  message_limit: { status: 409, message: `This ticket has reached the limit of ${TICKET_LIMITS.messagesPerTicket} messages. Open a new ticket.` },
  open_limit: { status: 409, message: `You can have at most ${TICKET_LIMITS.openTicketsPerPlayer} open tickets. Close one before opening another.` }
};

const sendWriteError = (res: Response, error: TicketWriteError): void => {
  const { status, message } = WRITE_ERRORS[error];
  res.status(status).json({ success: false, message });
};

// The logged-in user's id, or a 401 answer (null).
const userIdOr401 = (req: Request, res: Response): string | null => {
  const userId = req.user?.id;
  if (!userId) {
    res.status(401).json({ success: false, message: "Authentication required" });
    return null;
  }
  return userId;
};

// The ticket id from the URL, or a 400 answer (null). It only names the ticket: ownership is checked in the service.
const ticketIdOr400 = (req: Request, res: Response): string | null => {
  const ticketId = String(req.params.id);
  if (!mongoose.isValidObjectId(ticketId)) {
    res.status(400).json({ success: false, message: "Invalid ticket id." });
    return null;
  }
  return ticketId;
};

// GET /api/tickets/mine?page=1  (Tickets:View; 20 per page)
export const getMyTickets = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const userId = userIdOr401(req, res);
    if (!userId) return;

    const parsed = listSchema.safeParse(req.query ?? {});
    if (!parsed.success) {
      res.status(400).json({ success: false, message: `The only allowed filter is page, a whole number from 1 to ${MY_TICKETS_MAX_PAGE}.` });
      return;
    }

    res.set("Cache-Control", "no-store");
    res.status(200).json({ success: true, ...(await listMyTickets(userId, parsed.data.page)) });
  } catch (error) {
    next(error);
  }
};

// GET /api/tickets/mine/:id  (Tickets:View; own ticket only, otherwise 404)
export const getMyTicketById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const userId = userIdOr401(req, res);
    if (!userId) return;
    const ticketId = ticketIdOr400(req, res);
    if (!ticketId) return;

    const ticket = await getMyTicket(userId, ticketId);
    if (!ticket) {
      sendWriteError(res, "not_found");
      return;
    }

    res.set("Cache-Control", "no-store");
    res.status(200).json({ success: true, ticket });
  } catch (error) {
    next(error);
  }
};

// POST /api/tickets/mine  (Tickets:Create; at most 3 open tickets)
export const addMyTicket = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const userId = userIdOr401(req, res);
    if (!userId) return;

    const parsed = createSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: `Subject (${TICKET_LIMITS.subjectMin}-${TICKET_LIMITS.subjectMax}), a valid category and a message (${TICKET_LIMITS.firstMessageMin}-${TICKET_LIMITS.messageMax}) are required.`
      });
      return;
    }

    const result = await createMyTicket(userId, parsed.data);
    if (result === "open_limit") {
      sendWriteError(res, result);
      return;
    }

    res.status(201).json({ success: true, id: result.id });
  } catch (error) {
    next(error);
  }
};

// POST /api/tickets/mine/:id/replies  (Tickets:Reply; own open ticket with room left)
export const replyMyTicket = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const userId = userIdOr401(req, res);
    if (!userId) return;
    const ticketId = ticketIdOr400(req, res);
    if (!ticketId) return;

    const parsed = replySchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ success: false, message: `A message of 1-${TICKET_LIMITS.messageMax} characters is required.` });
      return;
    }

    const error = await replyToMyTicket(userId, ticketId, parsed.data.message);
    if (error) {
      sendWriteError(res, error);
      return;
    }

    res.status(201).json({ success: true });
  } catch (error) {
    next(error);
  }
};

// POST /api/tickets/mine/:id/close  (Tickets:Close; own ticket; a player cannot reopen it)
export const closeMyTicketById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const userId = userIdOr401(req, res);
    if (!userId) return;
    const ticketId = ticketIdOr400(req, res);
    if (!ticketId) return;

    if (!closeSchema.safeParse(req.body ?? {}).success) {
      res.status(400).json({ success: false, message: "Closing a ticket takes no fields." });
      return;
    }

    const error = await closeMyTicket(userId, ticketId);
    if (error) {
      sendWriteError(res, error);
      return;
    }

    res.status(200).json({ success: true });
  } catch (error) {
    next(error);
  }
};
