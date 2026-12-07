import type { ClientSession } from "mongoose";

import {
  AuditLog,
  type AuditAction,
  type AuditTarget,
  type AuditValues
} from "../models/AuditLog.js";
import { User } from "../models/User.js";

// At most 200 entries per page, and at most 500 pages (100 000 entries):
// a bigger page number would make MongoDB skip too many rows.
export const AUDIT_PAGE_SIZE = 200;
export const AUDIT_MAX_PAGE = 500;

// Only the Owner sees role changes (in the journal and in a player's history).
const OWNER_ONLY_ACTIONS: AuditAction[] = ["player.role_changed"];

// The part of an audit query that hides Owner-only entries from everyone else.
export const visibleAuditFilter = (
  viewerRole: string | undefined
): { actionType?: { $nin: AuditAction[] } } =>
  viewerRole === "Owner" ? {} : { actionType: { $nin: OWNER_ONLY_ACTIONS } };

export interface AuditEntryInput {
  // Leave empty for actions done by the system.
  actorId?: string;
  actorRole: string;
  actionType: AuditAction;
  targetType: AuditTarget;
  targetId: string;
  description: string;
  previousValues?: AuditValues;
  newValues?: AuditValues;
}

// Writes one entry. Pass the session of the surrounding transaction so the
// entry and the action are saved together, or not at all.
export const recordAudit = async (
  entry: AuditEntryInput,
  session?: ClientSession
): Promise<void> => {
  await AuditLog.create([entry], { session });
};

// The actor's role at the time of the action, for the journal.
export const actorRoleOf = async (actorId: string): Promise<string> => {
  const actor = await User.findById(actorId).select("role").lean();
  return actor?.role ?? "Unknown";
};

export const listAuditLogs = async (viewerId: string, page: number) => {
  const viewer = await User.findById(viewerId).select("role").lean();
  const filter = visibleAuditFilter(viewer?.role);

  // One extra row tells us whether an older page exists.
  const rows = await AuditLog.find(filter)
    .sort({ createdAt: -1, _id: -1 })
    .skip((page - 1) * AUDIT_PAGE_SIZE)
    .limit(AUDIT_PAGE_SIZE + 1)
    .lean();

  // No "older" button after the last allowed page.
  const hasMore = rows.length > AUDIT_PAGE_SIZE && page < AUDIT_MAX_PAGE;
  const logs = rows.slice(0, AUDIT_PAGE_SIZE);

  // Look up the actors' current display names in one query.
  const actorIds = [...new Set(logs.flatMap(log => (log.actorId ? [log.actorId.toString()] : [])))];
  const actors = await User.find({ _id: { $in: actorIds } }).select("displayName").lean();
  const names = new Map(actors.map(actor => [actor._id.toString(), actor.displayName]));

  return {
    page,
    hasMore,
    logs: logs.map(log => ({
      id: log._id.toString(),
      // No actor recorded: the system did it (shown as "System").
      isSystem: !log.actorId,
      // Null with isSystem false: the account no longer exists.
      actorName: log.actorId ? names.get(log.actorId.toString()) ?? null : null,
      actorRole: log.actorRole,
      actionType: log.actionType,
      targetType: log.targetType,
      targetId: log.targetId,
      description: log.description,
      previousValues: log.previousValues ?? null,
      newValues: log.newValues ?? null,
      timestamp: log.createdAt
    }))
  };
};
