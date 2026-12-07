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

// Answers "may this user do X?" for any number of permission keys.
export type PermissionCheck = (permissionKey: string) => boolean;

const NO_PERMISSIONS: PermissionCheck = () => false;

// Loads the user, their role and their overrides once (at most 3 queries), then answers
// every key from memory. Same rules as hasPermission above:
// - an unknown or inactive user has no permission;
// - the Owner has every permission;
// - an override (allow or deny) wins over the role;
// - role permissions match the key exactly; override keys are stored trimmed and lowercase
//   (see the UserPermission model), so they are looked up the same way.
// Use it when one request needs several permissions (for example the "can" flags of a list).
export const loadPermissionCheck = async (
  userId: string
): Promise<PermissionCheck> => {
  if (!mongoose.isValidObjectId(userId)) {
    return NO_PERMISSIONS;
  }

  const user = await User.findById(userId).lean();

  if (!user || user.accountStatus !== "active") {
    return NO_PERMISSIONS;
  }

  if (user.role === "Owner") {
    return () => true;
  }

  const [role, overrides] = await Promise.all([
    Role.findOne({ name: user.role }).lean(),
    UserPermission.find({ userId: user._id }).lean()
  ]);

  const rolePermissions = new Set(role?.permissions ?? []);
  const overrideEffects = new Map(
    overrides.map(override => [override.permissionKey, override.effect])
  );

  return permissionKey => {
    const effect = overrideEffects.get(permissionKey.trim().toLowerCase());

    if (effect) {
      return effect === "allow";
    }

    return rolePermissions.has(permissionKey);
  };
};
