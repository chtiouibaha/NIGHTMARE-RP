import mongoose from "mongoose";

import { Ticket, TICKET_LIMITS, type TicketCategory, type TicketStatus } from "../models/Ticket.js";
import { User } from "../models/User.js";
import { recordAudit } from "./audit.service.js";
import { loadPermissionCheck } from "./permission.service.js";
import { ticketReference } from "./ticket.service.js";

// Staff side of the support tickets. The routes already checked Tickets:Manage (the staff-queue
// gate) and the action's own permission. Staff never act on a ticket they opened themselves.
// The audit log records status changes, assignments, closes and reopens, never ticket text.

export const STAFF_TICKETS_PAGE_SIZE = 25;
export const STAFF_TICKETS_MAX_PAGE = 200;

export type StaffTicketError =
  | "not_found"
  | "own_ticket"
  | "closed"
  | "message_limit"
  | "same_status"
  | "same_assignee"
  | "invalid_assignee";

// What this staff member may do, for the buttons. The routes check again on every write.
export interface StaffTicketRights { reply: boolean; changeStatus: boolean; assign: boolean; close: boolean; }
const NO_RIGHTS: StaffTicketRights = { reply: false, changeStatus: false, assign: false, close: false };

export const staffRights = async (staffId: string): Promise<StaffTicketRights> => {
  const may = await loadPermissionCheck(staffId);
  return {
    reply: may("Tickets:Reply"),
    changeStatus: may("Tickets:Change Status"),
    assign: may("Tickets:Assign"),
    close: may("Tickets:Close")
  };
};

interface PersonRef { id: string; displayName: string; username: string; }

const peopleById = async (ids: (mongoose.Types.ObjectId | undefined | null)[]): Promise<Map<string, PersonRef>> => {
  const unique = [...new Set(ids.flatMap(id => (id ? [id.toString()] : [])))];
  const users = await User.find({ _id: { $in: unique } }).select("displayName username").lean();
  return new Map(users.map(user => [user._id.toString(), { id: user._id.toString(), displayName: user.displayName, username: user.username }]));
};

export interface StaffListFilters {
  page: number;
  status?: TicketStatus;
  category?: TicketCategory;
  assigned: "any" | "me" | "unassigned";
}

// GET /api/tickets/manage: newest activity first, 25 per page, never the message text.
export const listStaffTickets = async (staffId: string, filters: StaffListFilters) => {
  const match: Record<string, unknown> = {};
  if (filters.status) match.status = filters.status;
  if (filters.category) match.category = filters.category;
  if (filters.assigned === "me") match.assignedTo = new mongoose.Types.ObjectId(staffId);
  if (filters.assigned === "unassigned") match.assignedTo = { $exists: false };

  const [rows, can] = await Promise.all([
    Ticket.aggregate<{
      _id: mongoose.Types.ObjectId;
      userId: mongoose.Types.ObjectId;
      subject: string;
      category: TicketCategory;
      status: TicketStatus;
      assignedTo?: mongoose.Types.ObjectId;
      messageCount: number;
      createdAt: Date;
      lastMessageAt: Date;
      closedAt?: Date;
    }>([
      { $match: match },
      { $sort: { updatedAt: -1, _id: -1 } },
      { $skip: (filters.page - 1) * STAFF_TICKETS_PAGE_SIZE },
      { $limit: STAFF_TICKETS_PAGE_SIZE + 1 },
      {
        $project: {
          userId: 1, subject: 1, category: 1, status: 1, assignedTo: 1, createdAt: 1, lastMessageAt: 1, closedAt: 1,
          messageCount: { $size: "$messages" }
        }
      }
    ]),
    staffRights(staffId)
  ]);

  const page = rows.slice(0, STAFF_TICKETS_PAGE_SIZE);
  const people = await peopleById(page.flatMap(row => [row.userId, row.assignedTo]));

  return {
    page: filters.page,
    hasMore: rows.length > STAFF_TICKETS_PAGE_SIZE && filters.page < STAFF_TICKETS_MAX_PAGE,
    can,
    tickets: page.map(row => ({
      id: row._id.toString(),
      reference: ticketReference(row._id),
      subject: row.subject,
      category: row.category,
      status: row.status,
      // Null when the account no longer exists.
      player: people.get(row.userId.toString()) ?? null,
      assignee: row.assignedTo ? people.get(row.assignedTo.toString()) ?? null : null,
      // True for the staff member's own ticket: no staff action on it.
      own: row.userId.toString() === staffId,
      messageCount: row.messageCount,
      createdAt: row.createdAt,
      lastMessageAt: row.lastMessageAt,
      closedAt: row.closedAt ?? null
    }))
  };
};

// GET /api/tickets/manage/:id. Staff see who wrote each message. Null when not found.
export const getStaffTicket = async (staffId: string, ticketId: string) => {
  const [ticket, rights] = await Promise.all([
    Ticket.findById(ticketId).select("userId subject category status assignedTo messages createdAt lastMessageAt closedAt").lean(),
    staffRights(staffId)
  ]);

  if (!ticket) {
    return null;
  }

  const own = ticket.userId.toString() === staffId;
  const people = await peopleById([ticket.userId, ticket.assignedTo, ...ticket.messages.map(message => message.authorId)]);

  return {
    id: ticket._id.toString(),
    reference: ticketReference(ticket._id),
    subject: ticket.subject,
    category: ticket.category,
    status: ticket.status,
    player: people.get(ticket.userId.toString()) ?? null,
    assignee: ticket.assignedTo ? people.get(ticket.assignedTo.toString()) ?? null : null,
    own,
    can: own ? NO_RIGHTS : rights,
    messageCount: ticket.messages.length,
    createdAt: ticket.createdAt,
    lastMessageAt: ticket.lastMessageAt,
    closedAt: ticket.closedAt ?? null,
    messages: ticket.messages.map(message => ({
      id: message._id.toString(),
      fromStaff: message.fromStaff,
      // Null when the account no longer exists.
      authorName: people.get(message.authorId.toString())?.displayName ?? null,
      body: message.body,
      createdAt: message.createdAt
    }))
  };
};

// Why a write found nothing to change.
const whyNot = async (staffId: string, ticketId: string): Promise<StaffTicketError> => {
  const ticket = await Ticket.findById(ticketId).select("userId status messages").lean();
  if (!ticket) return "not_found";
  if (ticket.userId.toString() === staffId) return "own_ticket";
  if (ticket.status === "closed") return "closed";
  return "message_limit";
};

// POST /api/tickets/manage/:id/replies. One atomic update; the ticket becomes "answered".
// Not audited: the message itself records who wrote it and when.
export const replyAsStaff = async (staffId: string, ticketId: string, body: string): Promise<StaffTicketError | null> => {
  const now = new Date();
  const staff = new mongoose.Types.ObjectId(staffId);
  const updated = await Ticket.findOneAndUpdate(
    {
      _id: ticketId,
      userId: { $ne: staff },
      status: { $ne: "closed" },
      [`messages.${TICKET_LIMITS.messagesPerTicket - 1}`]: { $exists: false }
    },
    {
      $push: { messages: { authorId: staff, fromStaff: true, body, createdAt: now } },
      $set: { status: "answered", lastMessageAt: now }
    },
    { projection: { _id: 1 } }
  );

  return updated ? null : whyNot(staffId, ticketId);
};

// Loads the ticket inside the transaction and refuses unknown and own tickets.
const loadForChange = async (staffId: string, ticketId: string, session: mongoose.ClientSession) => {
  const ticket = await Ticket.findById(ticketId).select("userId status assignedTo").session(session);
  if (!ticket) return "not_found" as const;
  if (ticket.userId.toString() === staffId) return "own_ticket" as const;
  return ticket;
};

// PATCH /api/tickets/manage/:id/status: open or answered. From closed, this reopens the ticket.
// The change and its audit entry are saved together, or not at all.
export const changeTicketStatus = async (
  staffId: string,
  actorRole: string,
  ticketId: string,
  status: "open" | "answered"
): Promise<StaffTicketError | null> => {
  let result: StaffTicketError | null = null;

  await mongoose.connection.transaction(async session => {
    result = null;
    const ticket = await loadForChange(staffId, ticketId, session);
    if (typeof ticket === "string") { result = ticket; return; }
    if (ticket.status === status) { result = "same_status"; return; }

    const previous = ticket.status;
    const reopening = previous === "closed";
    await Ticket.updateOne(
      { _id: ticket._id, status: previous },
      reopening ? { $set: { status }, $unset: { closedAt: 1, closedBy: 1 } } : { $set: { status } },
      { session }
    );
    await recordAudit(
      {
        actorId: staffId,
        actorRole,
        actionType: reopening ? "ticket.reopened" : "ticket.status_changed",
        targetType: "Ticket",
        targetId: ticket.id,
        description: `${reopening ? "Reopened" : "Changed the status of"} ticket ${ticketReference(ticket._id)}`,
        previousValues: { status: previous },
        newValues: { status }
      },
      session
    );
  });

  return result;
};

// POST /api/tickets/manage/:id/close.
export const closeTicketAsStaff = async (staffId: string, actorRole: string, ticketId: string): Promise<StaffTicketError | null> => {
  let result: StaffTicketError | null = null;

  await mongoose.connection.transaction(async session => {
    result = null;
    const ticket = await loadForChange(staffId, ticketId, session);
    if (typeof ticket === "string") { result = ticket; return; }
    if (ticket.status === "closed") { result = "closed"; return; }

    const previous = ticket.status;
    await Ticket.updateOne(
      { _id: ticket._id, status: previous },
      { $set: { status: "closed", closedAt: new Date(), closedBy: new mongoose.Types.ObjectId(staffId) } },
      { session }
    );
    await recordAudit(
      {
        actorId: staffId,
        actorRole,
        actionType: "ticket.closed",
        targetType: "Ticket",
        targetId: ticket.id,
        description: `Closed ticket ${ticketReference(ticket._id)}`,
        previousValues: { status: previous },
        newValues: { status: "closed" }
      },
      session
    );
  });

  return result;
};

// PATCH /api/tickets/manage/:id/assign. Only to an active account with Tickets:Manage and
// Tickets:Reply that is not the ticket's author; null removes the assignee.
export const assignTicket = async (
  staffId: string,
  actorRole: string,
  ticketId: string,
  assigneeId: string | null
): Promise<StaffTicketError | null> => {
  let assignee: { _id: mongoose.Types.ObjectId; displayName: string } | null = null;

  if (assigneeId) {
    const [user, may] = await Promise.all([
      User.findById(assigneeId).select("displayName").lean(),
      loadPermissionCheck(assigneeId)
    ]);
    // loadPermissionCheck gives nothing to an unknown or inactive account.
    if (!user || !may("Tickets:Manage") || !may("Tickets:Reply")) {
      return "invalid_assignee";
    }
    assignee = { _id: user._id, displayName: user.displayName };
  }

  let result: StaffTicketError | null = null;

  await mongoose.connection.transaction(async session => {
    result = null;
    const ticket = await loadForChange(staffId, ticketId, session);
    if (typeof ticket === "string") { result = ticket; return; }
    if (ticket.status === "closed") { result = "closed"; return; }
    if (assignee && ticket.userId.equals(assignee._id)) { result = "invalid_assignee"; return; }

    const previousId = ticket.assignedTo?.toString() ?? null;
    if (previousId === (assignee?._id.toString() ?? null)) { result = "same_assignee"; return; }

    const previousName = previousId ? (await User.findById(previousId).select("displayName").session(session).lean())?.displayName ?? "Deleted account" : "Unassigned";
    await Ticket.updateOne(
      { _id: ticket._id },
      assignee ? { $set: { assignedTo: assignee._id } } : { $unset: { assignedTo: 1 } },
      { session }
    );
    await recordAudit(
      {
        actorId: staffId,
        actorRole,
        actionType: "ticket.assigned",
        targetType: "Ticket",
        targetId: ticket.id,
        description: assignee ? `Assigned ticket ${ticketReference(ticket._id)} to ${assignee.displayName}` : `Unassigned ticket ${ticketReference(ticket._id)}`,
        previousValues: { assignee: previousName },
        newValues: { assignee: assignee?.displayName ?? "Unassigned" }
      },
      session
    );
  });

  return result;
};
