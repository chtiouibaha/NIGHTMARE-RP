import mongoose, { Document, Schema } from "mongoose";

// Every action the journal knows about. Add a new one here before recording it.
export const AUDIT_ACTIONS = [
  "ban.created",
  "ban.lifted",
  "ban.expired",
  "application.approved",
  "application.rejected",
  "player.role_changed",
  "news.created",
  "news.updated",
  "news.deleted",
  "announcement.created",
  "announcement.updated",
  "announcement.deleted",
  "shop.product_created",
  "shop.product_updated",
  "shop.product_deleted",
  // Support tickets (staff only). Values hold statuses and staff names, never ticket text.
  "ticket.status_changed",
  "ticket.assigned",
  "ticket.closed",
  "ticket.reopened"
] as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[number];

export const AUDIT_TARGETS = [
  "Ban",
  "Application",
  "User",
  "NewsArticle",
  "Announcement",
  "Product",
  "Ticket"
] as const;

export type AuditTarget = (typeof AUDIT_TARGETS)[number];

// Only short values (title, id, old/new role or status). Never full content, never secrets.
export type AuditValues = Record<string, string>;

export interface IAuditLog extends Document {
  // Empty for actions done by the system (for example an expired ban).
  actorId?: mongoose.Types.ObjectId;
  // Role at the time of the action, so the history stays true after a role change.
  actorRole: string;
  actionType: AuditAction;
  targetType: AuditTarget;
  targetId: string;
  description: string;
  previousValues?: Map<string, string>;
  newValues?: Map<string, string>;
  createdAt: Date;
}

const MAX_VALUE_KEYS = 10;

const shortValues = {
  type: Map,
  of: { type: String, maxlength: 200 },
  default: undefined,
  validate: {
    validator: (value?: Map<string, string>) => !value || value.size <= MAX_VALUE_KEYS,
    message: `Audit values can hold ${MAX_VALUE_KEYS} short fields at most.`
  }
};

const auditLogSchema = new Schema<IAuditLog>(
  {
    actorId: { type: Schema.Types.ObjectId, ref: "User" },
    actorRole: { type: String, required: true, trim: true, maxlength: 50 },
    actionType: { type: String, enum: AUDIT_ACTIONS, required: true },
    targetType: { type: String, enum: AUDIT_TARGETS, required: true },
    targetId: { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, required: true, trim: true, maxlength: 300 },
    previousValues: shortValues,
    newValues: shortValues
  },
  // createdAt only: an audit entry never changes.
  { timestamps: { createdAt: true, updatedAt: false }, versionKey: false }
);

auditLogSchema.index({ createdAt: -1 });
auditLogSchema.index({ actorId: 1, createdAt: -1 });
auditLogSchema.index({ targetType: 1, targetId: 1 });

// The journal is append-only: block every update and delete through Mongoose.
const blockChange = () => {
  throw new Error("Audit logs are read-only.");
};

auditLogSchema.pre(
  [
    "updateOne",
    "updateMany",
    "findOneAndUpdate",
    "replaceOne",
    "findOneAndReplace",
    "deleteOne",
    "deleteMany",
    "findOneAndDelete"
  ],
  blockChange
);

export const AuditLog = mongoose.model<IAuditLog>("AuditLog", auditLogSchema);
