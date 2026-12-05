import { Role, SYSTEM_ROLES } from "../models/Role.js";
import { DEFAULT_ROLE_PERMISSIONS } from "../constants/default-permissions.js";
import { toPermissionKey } from "../utils/permission-key.js";

const ROLE_DESCRIPTIONS: Record<(typeof SYSTEM_ROLES)[number], string> = {
  Owner: "Full system access.",
  Admin: "Administrative access to assigned management areas.",
  Supervisor: "Supervises staff operations and moderation workflows.",
  Moderator: "Handles moderation and basic player support.",
  "Whitelisted Citizen": "Citizen account with whitelist approval.",
  Citizen: "Standard citizen account."
};

export const seedSystemRoles = async (): Promise<void> => {
  for (const roleName of SYSTEM_ROLES) {
    const modulePermissions = DEFAULT_ROLE_PERMISSIONS[roleName];

    const permissions = Object.entries(modulePermissions).flatMap(
      ([module, actions]) =>
        (actions ?? []).map(action =>
          toPermissionKey(
            module as keyof typeof modulePermissions,
            action
          )
        )
    );

    await Role.updateOne(
      { name: roleName },
      {
        $setOnInsert: {
          name: roleName,
          displayName: roleName,
          description: ROLE_DESCRIPTIONS[roleName],
          permissions,
          isSystemRole: true
        }
      },
      { upsert: true }
    );
  }

  console.log("System roles initialized.");
};