import mongoose, { Document, Schema } from "mongoose";

// Support tickets. Ticket text is personal, untrusted data: it is shown only as plain text,
// never written to the audit log, and a retention/deletion policy is a later decision.

export const TICKET_CATEGORIES = ["general", "player_report", "bug", "technical", "other"] as const;
export type TicketCategory = (typeof TICKET_CATEGORIES)[number];

// open: waiting for staff. answered: staff replied, waiting for the player. closed: no more replies.
export const TICKET_STATUSES = ["open", "answered", "closed"] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];

export const TICKET_LIMITS = {
  subjectMin: 3,
  subjectMax: 120,
  firstMessageMin: 20,
  messageMax: 2000,
  // Messages per ticket, the first one included.
  messagesPerTicket: 100,
  // Tickets that are not closed, per player.
  openTicketsPerPlayer: 3
} as const;

export interface ITicketMessage {
  _id: mongoose.Types.ObjectId;
  authorId: mongoose.Types.ObjectId;
  // Staff messages are shown to the player as "Staff", without the staff member's name.
  fromStaff: boolean;
  body: string;
  createdAt: Date;
}

export interface ITicket extends Document {
  userId: mongoose.Types.ObjectId;
  subject: string;
  category: TicketCategory;
  status: TicketStatus;
  assignedTo?: mongoose.Types.ObjectId;
  messages: ITicketMessage[];
  lastMessageAt: Date;
  closedAt?: Date;
  closedBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const messageSchema = new Schema<ITicketMessage>(
  {
    authorId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    fromStaff: { type: Boolean, required: true },
    body: { type: String, required: true, trim: true, minlength: 1, maxlength: TICKET_LIMITS.messageMax },
    createdAt: { type: Date, required: true, default: Date.now }
  },
  { versionKey: false }
);

const ticketSchema = new Schema<ITicket>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    subject: { type: String, required: true, trim: true, minlength: TICKET_LIMITS.subjectMin, maxlength: TICKET_LIMITS.subjectMax },
    category: { type: String, enum: TICKET_CATEGORIES, required: true },
    status: { type: String, enum: TICKET_STATUSES, required: true, default: "open" },
    assignedTo: { type: Schema.Types.ObjectId, ref: "User" },
    messages: {
      type: [messageSchema],
      required: true,
      validate: {
        validator: (messages: ITicketMessage[]) => messages.length >= 1 && messages.length <= TICKET_LIMITS.messagesPerTicket,
        message: `A ticket holds 1 to ${TICKET_LIMITS.messagesPerTicket} messages.`
      }
    },
    lastMessageAt: { type: Date, required: true, default: Date.now },
    closedAt: { type: Date },
    closedBy: { type: Schema.Types.ObjectId, ref: "User" }
  },
  { timestamps: true, versionKey: false }
);

// A player's own tickets, newest activity first.
ticketSchema.index({ userId: 1, updatedAt: -1 });
// The staff queue by status (step T-b).
ticketSchema.index({ status: 1, updatedAt: -1 });
// "Assigned to me" in the staff queue (step T-b).
ticketSchema.index({ assignedTo: 1, status: 1 });

export const Ticket = mongoose.model<ITicket>("Ticket", ticketSchema);
