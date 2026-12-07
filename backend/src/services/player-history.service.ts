import mongoose from "mongoose";

import { AuditLog } from "../models/AuditLog.js";
import { Ban } from "../models/Ban.js";
import { User } from "../models/User.js";
import { WhitelistApplication } from "../models/WhitelistApplication.js";
import { visibleAuditFilter } from "./audit.service.js";
import { loadPermissionCheck } from "./permission.service.js";

// At most 50 entries per section, newest first. "total" is the true number, "hasMore" says more exist.
export const HISTORY_LIMIT = 50;

export interface HistorySection<T> {
  items: T[];
  total: number;
  hasMore: boolean;
}

// Only short facts. Never the application answers, review notes, lift notes,
// audit descriptions or audit values.
export interface HistoryApplication {
  id: string;
  status: "pending" | "approved" | "rejected";
  characterName: string;
  createdAt: Date;
  reviewedAt: Date | null;
  reviewer: string | null;
}

export interface HistoryBan {
  id: string;
  reason: string;
  type: "temporary" | "permanent";
  status: "active" | "lifted" | "expired";
  startsAt: Date;
  expiresAt: Date | null;
  liftedAt: Date | null;
}

export interface HistoryAuditEvent {
  id: string;
  action: string;
  // No actor recorded: the system did it.
  isSystem: boolean;
  // Null with isSystem false: the account no longer exists.
  actorName: string | null;
  createdAt: Date;
}

// A section is null when the viewer lacks its View permission.
export interface PlayerHistory {
  applications: HistorySection<HistoryApplication> | null;
  bans: HistorySection<HistoryBan> | null;
  audit: HistorySection<HistoryAuditEvent> | null;
}

const NEWEST_FIRST = { createdAt: -1, _id: -1 } as const;

// One extra row tells whether more exist.
const section = <T>(rows: T[], total: number): HistorySection<T> => ({
  items: rows.slice(0, HISTORY_LIMIT),
  total,
  hasMore: rows.length > HISTORY_LIMIT
});

// Current display names of the given users, in one query.
const displayNames = async (ids: (mongoose.Types.ObjectId | undefined)[]): Promise<Map<string, string>> => {
  const unique = [...new Set(ids.flatMap(id => (id ? [id.toString()] : [])))];
  const users = await User.find({ _id: { $in: unique } }).select("displayName").lean();
  return new Map(users.map(user => [user._id.toString(), user.displayName]));
};

// GET /api/players/:id/history. Returns null when the player does not exist.
// The route already checked Players:View; each section also needs its own View permission.
export const getPlayerHistory = async (playerId: string, viewerId: string): Promise<PlayerHistory | null> => {
  if (!mongoose.isValidObjectId(playerId) || !(await User.exists({ _id: playerId }))) {
    return null;
  }

  const [may, viewer] = await Promise.all([
    loadPermissionCheck(viewerId),
    User.findById(viewerId).select("role").lean()
  ]);

  const [applications, bans, audit] = await Promise.all([
    may("Whitelist Applications:View") ? applicationSection(playerId) : null,
    may("Bans:View") ? banSection(playerId) : null,
    may("Audit Logs:View") ? auditSection(playerId, viewer?.role) : null
  ]);

  return { applications, bans, audit };
};

const applicationSection = async (playerId: string): Promise<HistorySection<HistoryApplication>> => {
  const filter = { userId: playerId };
  const [rows, total] = await Promise.all([
    WhitelistApplication.find(filter)
      .select("status characterName createdAt reviewedAt reviewedBy")
      .sort(NEWEST_FIRST)
      .limit(HISTORY_LIMIT + 1)
      .lean(),
    WhitelistApplication.countDocuments(filter)
  ]);
  const names = await displayNames(rows.map(row => row.reviewedBy));

  return section(
    rows.map(row => ({
      id: row._id.toString(),
      status: row.status,
      characterName: row.characterName,
      createdAt: row.createdAt,
      reviewedAt: row.reviewedAt ?? null,
      reviewer: row.reviewedBy ? names.get(row.reviewedBy.toString()) ?? null : null
    })),
    total
  );
};

const banSection = async (playerId: string): Promise<HistorySection<HistoryBan>> => {
  const filter = { userId: playerId };
  const [rows, total] = await Promise.all([
    Ban.find(filter)
      .select("reason type status startsAt expiresAt liftedAt createdAt")
      .sort(NEWEST_FIRST)
      .limit(HISTORY_LIMIT + 1)
      .lean(),
    Ban.countDocuments(filter)
  ]);

  return section(
    rows.map(row => ({
      id: row._id.toString(),
      reason: row.reason,
      type: row.type,
      status: row.status,
      startsAt: row.startsAt,
      expiresAt: row.expiresAt ?? null,
      liftedAt: row.liftedAt ?? null
    })),
    total
  );
};

// The events about this player: the player as a user (role changes), and all of their
// bans and applications (not only the 50 shown). Non-Owners never see role changes,
// in the list or in the total (same rule as the audit journal).
const auditSection = async (playerId: string, viewerRole: string | undefined): Promise<HistorySection<HistoryAuditEvent>> => {
  const [banIds, applicationIds] = await Promise.all([
    Ban.find({ userId: playerId }).distinct("_id"),
    WhitelistApplication.find({ userId: playerId }).distinct("_id")
  ]);
  const filter = {
    $or: [
      { targetType: "User" as const, targetId: playerId },
      { targetType: "Ban" as const, targetId: { $in: banIds.map(id => id.toString()) } },
      { targetType: "Application" as const, targetId: { $in: applicationIds.map(id => id.toString()) } }
    ],
    ...visibleAuditFilter(viewerRole)
  };
  const [rows, total] = await Promise.all([
    AuditLog.find(filter)
      .select("actorId actionType createdAt")
      .sort(NEWEST_FIRST)
      .limit(HISTORY_LIMIT + 1)
      .lean(),
    AuditLog.countDocuments(filter)
  ]);
  const names = await displayNames(rows.map(row => row.actorId));

  return section(
    rows.map(row => ({
      id: row._id.toString(),
      action: row.actionType,
      isSystem: !row.actorId,
      actorName: row.actorId ? names.get(row.actorId.toString()) ?? null : null,
      createdAt: row.createdAt
    })),
    total
  );
};
