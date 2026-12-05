import mongoose from "mongoose";
import { User } from "../models/User.js";
import { Role } from "../models/Role.js";
import { UserPermission } from "../models/UserPermission.js";

export const hasPermission = async (
  userId: string,
  permissionKey: string
): Promise<boolean> => {
  if (!mongoose.isValidObjectId(userId)) {
    return false;
  }

  const user = await User.findById(userId).lean();

  if (!user || user.accountStatus !== "active") {
    return false;
  }

  // Owner always has full access.
  if (user.role === "Owner") {
    return true;
  }

  const role = await Role.findOne({
    name: user.role
  }).lean();

  const roleHasPermission =
    role?.permissions.includes(permissionKey) ?? false;

  const override = await UserPermission.findOne({
    userId: user._id,
    permissionKey
  }).lean();

  // Individual overrides take priority over role permissions.
  if (override) {
    return override.effect === "allow";
  }

  return roleHasPermission;
};
