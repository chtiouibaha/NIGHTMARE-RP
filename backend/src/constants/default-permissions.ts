import { UserRole } from "../models/Role.js";
import {
  PERMISSION_MODULES,
  PERMISSION_ACTIONS,
  PermissionModule,
  PermissionAction
} from "./permissions.js";

export type RolePermissionMap = Record<
  UserRole,
  Partial<Record<PermissionModule, readonly PermissionAction[]>>
>;

const fullPermissions = Object.fromEntries(
  PERMISSION_MODULES.map(module => [
    module,
    [...PERMISSION_ACTIONS[module]]
  ])
) as Partial<Record<PermissionModule, readonly PermissionAction[]>>;

export const DEFAULT_ROLE_PERMISSIONS: RolePermissionMap = {
  Owner: fullPermissions,

  Admin: {
    Dashboard: ["View"],
    Players: ["View"],
    "Whitelist Applications": ["View"],
    Bans: ["View"],
    Announcements: ["View"],
    News: ["View"],
    Shop: ["View"],
    "Audit Logs": ["View"],
    "Roles & Permissions": ["View"],
    // Read-only staff ticket queue.
    Tickets: ["View", "Manage"]
  },

  Supervisor: {
    Dashboard: ["View"],
    Players: ["View", "Edit", "Manage"],
    "Whitelist Applications": ["View", "Approve", "Reject", "Manage"],
    Bans: ["View", "Approve", "Reject", "Manage"],
    Announcements: ["View", "Create", "Edit", "Delete", "Publish", "Manage"],
    News: ["View", "Create", "Edit", "Delete", "Publish", "Manage"],
    Shop: ["View"],
    "Audit Logs": ["View"],
    Tickets: ["View", "Reply", "Assign", "Change Status", "Close", "Manage"]
  },

  Moderator: {
    Dashboard: ["View"],
    Players: ["View"],
    "Whitelist Applications": ["View"],
    Bans: ["View"],
    Shop: ["View"],
    "Audit Logs": ["View"],
    Tickets: ["View", "Reply", "Change Status", "Close", "Manage"]
  },

  "Whitelisted Citizen": {
    Tickets: ["View", "Create", "Reply", "Close"],
    Orders: ["View", "Create"]
  },

  Citizen: {
    Tickets: ["View", "Create", "Reply", "Close"],
    Orders: ["View", "Create"]
  }
};
