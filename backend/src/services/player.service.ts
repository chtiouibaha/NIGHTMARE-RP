import mongoose from "mongoose";
import { User } from "../models/User.js";
import { recordAudit } from "./audit.service.js";

export const listPlayers = async () => {
  const users = await User.find()
    .select("username displayName role accountStatus whitelistStatus createdAt")
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();

  return users.map(user => ({
    id: user._id.toString(),
    username: user.username,
    displayName: user.displayName,
    role: user.role,
    accountStatus: user.accountStatus,
    whitelistStatus: user.whitelistStatus,
    createdAt: user.createdAt
  }));
};


export const ASSIGNABLE_ROLES = [
  "Admin",
  "Supervisor",
  "Moderator",
  "Whitelisted Citizen",
  "Citizen"
] as const;

export type AssignableRole = (typeof ASSIGNABLE_ROLES)[number];

export type RoleChangeResult = "changed" | "not_found" | "protected" | "not_owner";

export const changePlayerRole = async (
  playerId: string,
  role: AssignableRole,
  actorId: string
): Promise<RoleChangeResult> => {
  // Only the Owner changes roles, even if a permission override would allow it.
  // Checked first, so a non-Owner learns nothing about the target player.
  const actor = await User.findById(actorId).select("role").lean();

  if (actor?.role !== "Owner") {
    return "not_owner";
  }

  if (!mongoose.isValidObjectId(playerId)) {
    return "not_found";
  }

  let changed = false;

  // The role change and its journal entry are saved together, or not at all.
  await mongoose.connection.transaction(async session => {
    // An Owner's role can never be changed here.
    // "before" gives the old role, read in the same step as the change.
    const previous = await User.findOneAndUpdate(
      { _id: playerId, role: { $ne: "Owner" } },
      { $set: { role } },
      { returnDocument: "before", session }
    )
      .select("role displayName")
      .lean();

    changed = previous !== null;

    // Nothing to record when the player already had this role.
    if (!previous || previous.role === role) {
      return;
    }

    // Only the old and the new role go into the values.
    await recordAudit(
      {
        actorId,
        actorRole: actor?.role ?? "Unknown",
        actionType: "player.role_changed",
        targetType: "User",
        targetId: playerId,
        description: `Changed the role of ${previous.displayName}`,
        previousValues: { role: previous.role },
        newValues: { role }
      },
      session
    );
  });

  if (changed) {
    return "changed";
  }

  return (await User.exists({ _id: playerId })) ? "protected" : "not_found";
};