import mongoose from "mongoose";

import {
  Ticket,
  TICKET_LIMITS,
  type TicketCategory,
  type TicketStatus
} from "../models/Ticket.js";

// Player side of the support tickets. Every query is filtered by the player's own id (from the
// login cookie), so a player can never read or change another player's ticket: it is "not found".

export const MY_TICKETS_PAGE_SIZE = 20;
export const MY_TICKETS_MAX_PAGE = 100;

// Display only (#A1B2C3): the last 6 characters of the id. Never used to find a ticket.
export const ticketReference = (id: mongoose.Types.ObjectId | string): string =>
  `#${id.toString().slice(-6).toUpperCase()}`;

export interface MyTicketSummary {
  id: string;
  reference: string;
  subject: string;
  category: TicketCategory;
  status: TicketStatus;
  messageCount: number;
  createdAt: Date;
  lastMessageAt: Date;
  closedAt: Date | null;
}

// What the player sees of a message: never the author id, never a staff member's name.
export interface MyTicketMessage {
  id: string;
  fromStaff: boolean;
  body: string;
  createdAt: Date;
}

export interface MyTicket extends MyTicketSummary {
  messages: MyTicketMessage[];
}

export type TicketWriteError = "not_found" | "closed" | "message_limit" | "open_limit";

const ownFilter = (userId: string, ticketId: string) => ({ _id: ticketId, userId });

// GET /api/tickets/mine?page=1: newest activity first, without the messages.
export const listMyTickets = async (userId: string, page: number) => {
  const rows = await Ticket.aggregate<{
    _id: mongoose.Types.ObjectId;
    subject: string;
    category: TicketCategory;
    status: TicketStatus;
    messageCount: number;
    createdAt: Date;
    lastMessageAt: Date;
    closedAt?: Date;
  }>([
    { $match: { userId: new mongoose.Types.ObjectId(userId) } },
    { $sort: { updatedAt: -1, _id: -1 } },
    { $skip: (page - 1) * MY_TICKETS_PAGE_SIZE },
    { $limit: MY_TICKETS_PAGE_SIZE + 1 },
    {
      $project: {
        subject: 1, category: 1, status: 1, createdAt: 1, lastMessageAt: 1, closedAt: 1,
        messageCount: { $size: "$messages" }
      }
    }
  ]);

  const tickets: MyTicketSummary[] = rows.slice(0, MY_TICKETS_PAGE_SIZE).map(row => ({
    id: row._id.toString(),
    reference: ticketReference(row._id),
    subject: row.subject,
    category: row.category,
    status: row.status,
    messageCount: row.messageCount,
    createdAt: row.createdAt,
    lastMessageAt: row.lastMessageAt,
    closedAt: row.closedAt ?? null
  }));

  return { page, hasMore: rows.length > MY_TICKETS_PAGE_SIZE && page < MY_TICKETS_MAX_PAGE, tickets };
};

// GET /api/tickets/mine/:id. Null when the ticket does not exist or is not this player's.
export const getMyTicket = async (userId: string, ticketId: string): Promise<MyTicket | null> => {
  const ticket = await Ticket.findOne(ownFilter(userId, ticketId))
    .select("subject category status messages createdAt lastMessageAt closedAt")
    .lean();

  if (!ticket) {
    return null;
  }

  return {
    id: ticket._id.toString(),
    reference: ticketReference(ticket._id),
    subject: ticket.subject,
    category: ticket.category,
    status: ticket.status,
    messageCount: ticket.messages.length,
    createdAt: ticket.createdAt,
    lastMessageAt: ticket.lastMessageAt,
    closedAt: ticket.closedAt ?? null,
    messages: ticket.messages.map(message => ({
      id: message._id.toString(),
      fromStaff: message.fromStaff,
      body: message.body,
      createdAt: message.createdAt
    }))
  };
};

// POST /api/tickets/mine. At most 3 tickets that are not closed per player.
export const createMyTicket = async (
  userId: string,
  input: { subject: string; category: TicketCategory; message: string }
): Promise<{ id: string } | "open_limit"> => {
  const openCount = await Ticket.countDocuments({ userId, status: { $ne: "closed" } });

  if (openCount >= TICKET_LIMITS.openTicketsPerPlayer) {
    return "open_limit";
  }

  const now = new Date();
  const ticket = await Ticket.create({
    userId,
    subject: input.subject,
    category: input.category,
    status: "open",
    messages: [{ authorId: userId, fromStaff: false, body: input.message, createdAt: now }],
    lastMessageAt: now
  });

  return { id: ticket.id };
};

// Why a write found no ticket to change: not this player's, closed, or full.
const whyNot = async (userId: string, ticketId: string): Promise<TicketWriteError> => {
  const ticket = await Ticket.findOne(ownFilter(userId, ticketId)).select("status messages").lean();
  if (!ticket) return "not_found";
  if (ticket.status === "closed") return "closed";
  return "message_limit";
};

// POST /api/tickets/mine/:id/replies. One atomic update: only an own, open ticket with room left.
// The ticket goes back to "open" (waiting for staff).
export const replyToMyTicket = async (
  userId: string,
  ticketId: string,
  body: string
): Promise<TicketWriteError | null> => {
  const now = new Date();
  const updated = await Ticket.findOneAndUpdate(
    {
      ...ownFilter(userId, ticketId),
      status: { $ne: "closed" },
      [`messages.${TICKET_LIMITS.messagesPerTicket - 1}`]: { $exists: false }
    },
    {
      $push: { messages: { authorId: new mongoose.Types.ObjectId(userId), fromStaff: false, body, createdAt: now } },
      $set: { status: "open", lastMessageAt: now }
    },
    { projection: { _id: 1 } }
  );

  return updated ? null : whyNot(userId, ticketId);
};

// POST /api/tickets/mine/:id/close. A player can close an own ticket, but not reopen it.
export const closeMyTicket = async (userId: string, ticketId: string): Promise<TicketWriteError | null> => {
  const updated = await Ticket.findOneAndUpdate(
    { ...ownFilter(userId, ticketId), status: { $ne: "closed" } },
    { $set: { status: "closed", closedAt: new Date(), closedBy: new mongoose.Types.ObjectId(userId) } },
    { projection: { _id: 1 } }
  );

  if (updated) {
    return null;
  }

  const exists = await Ticket.exists(ownFilter(userId, ticketId));
  return exists ? "closed" : "not_found";
};
