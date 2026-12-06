import mongoose from "mongoose";

import { Ban, type BanType } from "../models/Ban.js";
import { User } from "../models/User.js";
import { recordAudit } from "./audit.service.js";

type PersonName = { username: string; displayName: string } | null;

const STAFF_ROLES = ["Admin", "Supervisor", "Moderator"];

// Short duration text for the journal, for example "7 days" or "permanent".
const durationText = (type: BanType, days?: number): string =>
  type === "permanent" ? "permanent" : `${days ?? 0} day${days === 1 ? "" : "s"}`;

// Name of the banned player for the journal description.
const playerName = async (
  userId: mongoose.Types.ObjectId,
  session: mongoose.ClientSession
): Promise<string> => {
  const user = await User.findById(userId).select("displayName").session(session).lean();
  return user?.displayName ?? "a deleted account";
};

// Ends temporary bans whose time is up and re-activates those accounts.
export const expireDueBans = async (): Promise<void> => {
  const due = await Ban.find({
    status: "active",
    type: "temporary",
    expiresAt: { $lte: new Date() }
  }).select("_id userId");

  for (const ban of due) {
    await mongoose.connection.transaction(async session => {
      const updated = await Ban.findOneAndUpdate(
        { _id: ban._id, status: "active" },
        { $set: { status: "expired" } },
        { session }
      );

      if (updated) {
        await User.updateOne(
          { _id: ban.userId, accountStatus: "banned" },
          { $set: { accountStatus: "active" } },
          { session }
        );

        // No actorId: the system ended this ban (shown as "System").
        await recordAudit(
          {
            actorRole: "System",
            actionType: "ban.expired",
            targetType: "Ban",
            targetId: ban._id.toString(),
            description: `Temporary ban expired for ${await playerName(ban.userId, session)}`,
            previousValues: { status: "active" },
            newValues: { status: "expired" }
          },
          session
        );
      }
    });
  }
};

export const listBans = async () => {
  await expireDueBans();

  const bans = await Ban.find()
    .sort({ createdAt: -1 })
    .limit(200)
    .populate<{ userId: PersonName }>("userId", "username displayName")
    .populate<{ createdBy: PersonName }>("createdBy", "username displayName")
    .populate<{ liftedBy?: PersonName }>("liftedBy", "displayName")
    .lean();

  return bans.map(ban => ({
    id: ban._id.toString(),
    playerId: ban.userId ? String((ban.userId as unknown as { _id: unknown })._id) : null,
    username: ban.userId?.username ?? null,
    displayName: ban.userId?.displayName ?? null,
    reason: ban.reason,
    type: ban.type,
    status: ban.status,
    startsAt: ban.startsAt,
    expiresAt: ban.expiresAt ?? null,
    staffMember: ban.createdBy?.displayName ?? null,
    liftedBy: ban.liftedBy?.displayName ?? null,
    liftedAt: ban.liftedAt ?? null,
    liftNotes: ban.liftNotes ?? ""
  }));
};

export type CreateBanResult =
  | "created"
  | "not_found"
  | "protected"
  | "already_banned";

export const createBan = async (
  targetId: string,
  moderatorId: string,
  input: { reason: string; type: BanType; days?: number }
): Promise<CreateBanResult> => {
  if (!mongoose.isValidObjectId(targetId)) {
    return "not_found";
  }

  const [target, moderator] = await Promise.all([
    User.findById(targetId).select("role accountStatus displayName"),
    User.findById(moderatorId).select("role")
  ]);

  if (!target || !moderator) {
    return "not_found";
  }

  // Owners are never bannable; staff can only be banned by an Owner.
  if (
    target.role === "Owner" ||
    (STAFF_ROLES.includes(target.role) && moderator.role !== "Owner")
  ) {
    return "protected";
  }

  const startsAt = new Date();
  const expiresAt =
    input.type === "temporary" && input.days
      ? new Date(startsAt.getTime() + input.days * 24 * 60 * 60 * 1000)
      : undefined;

  let result: CreateBanResult = "created";

  try {
    await mongoose.connection.transaction(async session => {
      const [ban] = await Ban.create(
        [
          {
            userId: target._id,
            reason: input.reason,
            type: input.type,
            startsAt,
            expiresAt,
            createdBy: moderatorId
          }
        ],
        { session }
      );

      await User.updateOne(
        { _id: target._id },
        { $set: { accountStatus: "banned" } },
        { session }
      );

      // Short values only: the full reason stays in the ban record.
      const duration = durationText(input.type, input.days);
      await recordAudit(
        {
          actorId: moderatorId,
          actorRole: moderator.role,
          actionType: "ban.created",
          targetType: "Ban",
          targetId: ban._id.toString(),
          description: `Banned ${target.displayName} (${duration})`,
          previousValues: { accountStatus: target.accountStatus },
          newValues: {
            status: "active",
            type: input.type,
            duration,
            accountStatus: "banned",
            ...(expiresAt ? { expiresAt: expiresAt.toISOString() } : {})
          }
        },
        session
      );
    });
  } catch (error) {
    if ((error as { code?: number }).code === 11000) {
      return "already_banned";
    }
    throw error;
  }

  return result;
};

// Returns false when there is no active ban with this ID.
export const liftBan = async (
  banId: string,
  moderatorId: string,
  notes: string
): Promise<boolean> => {
  if (!mongoose.isValidObjectId(banId)) {
    return false;
  }

  let lifted = false;

  // The role at the time of the action, for the journal.
  const moderator = await User.findById(moderatorId).select("role").lean();

  await mongoose.connection.transaction(async session => {
    const ban = await Ban.findOneAndUpdate(
      { _id: banId, status: "active" },
      {
        $set: {
          status: "lifted",
          liftedBy: moderatorId,
          liftedAt: new Date(),
          liftNotes: notes
        }
      },
      { returnDocument: "after", session }
    );

    lifted = ban !== null;

    if (!ban) {
      return;
    }

    await User.updateOne(
      { _id: ban.userId, accountStatus: "banned" },
      { $set: { accountStatus: "active" } },
      { session }
    );

    // The lift notes are not copied here: they can be long free text.
    await recordAudit(
      {
        actorId: moderatorId,
        actorRole: moderator?.role ?? "Unknown",
        actionType: "ban.lifted",
        targetType: "Ban",
        targetId: ban._id.toString(),
        description: `Lifted the ${ban.type} ban of ${await playerName(ban.userId, session)}`,
        previousValues: { status: "active" },
        newValues: { status: "lifted", type: ban.type }
      },
      session
    );
  });

  return lifted;
};
