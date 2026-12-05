export const PERMISSION_MODULES = [
  "Dashboard",
  "Players",
  "Whitelist Applications",
  "Bans",
  "Announcements",
  "News",
  "Shop",
  "Audit Logs",
  "Roles & Permissions",
  "Tickets",
  "FiveM Server",
  "Analytics",
  "Orders"
] as const;

export type PermissionModule =
  (typeof PERMISSION_MODULES)[number];

export const PERMISSION_ACTIONS = {
  Dashboard: ["View"],

  Players: ["View", "Edit", "Manage"],

  "Whitelist Applications": [
    "View", "Approve", "Reject", "Manage"
  ],

  Bans: [
    "View", "Create", "Edit", "Delete",
    "Approve", "Reject", "Manage"
  ],

  Announcements: [
    "View", "Create", "Edit", "Delete", "Publish", "Manage"
  ],

  News: [
    "View", "Create", "Edit", "Delete", "Publish", "Manage"
  ],

  Shop: ["View", "Create", "Edit", "Delete", "Manage"],

  "Audit Logs": ["View"],

  "Roles & Permissions": ["View", "Edit", "Manage"],

  Tickets: [
    "View", "Create", "Reply", "Assign",
    "Change Status", "Close", "Manage"
  ],

  "FiveM Server": ["View", "Manage"],

  Analytics: ["View", "Manage"],

  Orders: ["View", "Create", "Edit", "Close", "Manage"]
} as const;

export type PermissionAction =
  (typeof PERMISSION_ACTIONS)[PermissionModule][number];

export type PermissionKey = `${PermissionModule}:${string}`;

export const isValidPermission = (
  module: string,
  action: string
): boolean => {
  if (!PERMISSION_MODULES.includes(module as PermissionModule)) {
    return false;
  }

  const actions =
    PERMISSION_ACTIONS[module as PermissionModule] as readonly string[];

  return actions.includes(action);
};
