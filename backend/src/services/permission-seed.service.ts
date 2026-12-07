import { Permission } from "../models/Permission.js";
import {
  PERMISSION_MODULES,
  PERMISSION_ACTIONS,
  PERMISSION_DESCRIPTIONS
} from "../constants/permissions.js";
import { toPermissionKey } from "../utils/permission-key.js";

export const seedPermissions = async (): Promise<void> => {
  for (const module of PERMISSION_MODULES) {
    const actions = PERMISSION_ACTIONS[module];

    for (const action of actions) {
      const key = toPermissionKey(module, action);

      await Permission.updateOne(
        { key },
        {
          $setOnInsert: {
            key,
            name: `${module} - ${action}`,
            description: PERMISSION_DESCRIPTIONS[key] ?? `${action} permission for ${module}.`,
            module
          }
        },
        { upsert: true }
      );
    }
  }

  console.log("Permission catalog initialized.");
};