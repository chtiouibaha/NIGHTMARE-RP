import mongoose from "mongoose";
import { User } from "../models/User.js";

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

export type RoleChangeResult = "changed" | "not_found" | "protected";

export const changePlayerRole = async (
  playerId: string,
  role: AssignableRole
): Promise<RoleChangeResult> => {
  if (!mongoose.isValidObjectId(playerId)) {
    return "not_found";
  }

  // An Owner's role can never be changed here.
  const updated = await User.findOneAndUpdate(
    { _id: playerId, role: { $ne: "Owner" } },
    { $set: { role } },
    { returnDocument: "after" }
  );

  if (updated) {
    return "changed";
  }

  return (await User.exists({ _id: playerId })) ? "protected" : "not_found";
};