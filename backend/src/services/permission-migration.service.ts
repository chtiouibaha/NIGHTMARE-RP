import mongoose from "mongoose";
import { Permission } from "../models/Permission.js";
import { Role } from "../models/Role.js";
import { UserPermission } from "../models/UserPermission.js";
import {
  PERMISSION_MODULES,
  PERMISSION_ACTIONS
} from "../constants/permissions.js";
import { toPermissionKey } from "../utils/permission-key.js";

export const migratePermissionKeys = async (): Promise<void> => {
  const session = await mongoose.startSession();

  try {
    await session.withTransaction(async () => {
      const permissions = await Permission.find().session(session);

      const groups = new Map<
        string,
        {
          canonicalKey: string;
          module: string;
          action: string;
          documents: typeof permissions;
        }
      >();

      // Validate and group duplicate permissions.
      for (const permission of permissions) {
        const module = PERMISSION_MODULES.find(
          item =>
            item.toLowerCase() === permission.module.toLowerCase()
        );

        if (!module) {
          throw new Error(`Unknown module: ${permission.module}`);
        }

        const storedAction = permission.key.split(":")[1];

        const action = PERMISSION_ACTIONS[module].find(
          item => item.toLowerCase() === storedAction?.toLowerCase()
        );

        if (!action) {
          throw new Error(`Unknown permission: ${permission.key}`);
        }

        const canonicalKey = toPermissionKey(module, action);
        const normalizedKey = canonicalKey.toLowerCase();

        const existing = groups.get(normalizedKey);

        if (existing) {
          existing.documents.push(permission);
        } else {
          groups.set(normalizedKey, {
            canonicalKey,
            module,
            action,
            documents: [permission]
          });
        }
      }

      const canonicalMap = new Map<string, string>();

      // Remove duplicate documents before updating unique keys.
      for (const group of groups.values()) {
        const keeper =
          group.documents.find(
            item => item.key === group.canonicalKey
          ) ?? group.documents[0];

        for (const duplicate of group.documents) {
          canonicalMap.set(
            duplicate.key.toLowerCase(),
            group.canonicalKey
          );

          if (!duplicate._id.equals(keeper._id)) {
            await Permission.deleteOne({
              _id: duplicate._id
            }).session(session);
          }
        }

        keeper.key = group.canonicalKey;
        keeper.module = group.module;
        keeper.name = `${group.module} - ${group.action}`;

        await keeper.save({ session });
      }

      // Update role permission references.
      const roles = await Role.find().session(session);

      for (const role of roles) {
        const updated = role.permissions.map(key => {
          const canonicalKey = canonicalMap.get(key.toLowerCase());

          if (!canonicalKey) {
            throw new Error(
              `Unknown permission in role ${role.name}: ${key}`
            );
          }

          return canonicalKey;
        });

        role.permissions = [...new Set(updated)];
        await role.save({ session });
      }

      // Update individual permission overrides.
      const overrides = await UserPermission.find().session(session);

      for (const override of overrides) {
        const canonicalKey = canonicalMap.get(
          override.permissionKey.toLowerCase()
        );

        if (!canonicalKey) {
          throw new Error(
            `Unknown user permission: ${override.permissionKey}`
          );
        }

        override.permissionKey = canonicalKey;
        await override.save({ session });
      }

      console.log(
        `Migration completed. Permissions: ${groups.size}, roles: ${roles.length}, overrides: ${overrides.length}`
      );
    });
  } finally {
    await session.endSession();
  }
};