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

// Catalog descriptions that need more than "<Action> permission for <Module>."
// Tickets: Tickets:Manage is the staff-queue gate (see every player's tickets). Every staff
// action needs Manage AND its own action. Without Manage, View, Create, Reply and Close only
// reach your own tickets. Staff roles have no Tickets:Create by default: they cannot open tickets in v1.
export const PERMISSION_DESCRIPTIONS: Readonly<Record<string, string>> = {
  "Tickets:View": "See your own support tickets. Seeing other players' tickets also needs Tickets:Manage.",
  "Tickets:Create": "Open your own support tickets.",
  "Tickets:Reply": "Reply to your own tickets. With Tickets:Manage, also reply to any ticket as staff.",
  "Tickets:Close": "Close your own tickets. With Tickets:Manage, also close any ticket as staff.",
  "Tickets:Assign": "With Tickets:Manage: assign tickets to staff who have Tickets:Manage and Tickets:Reply.",
  "Tickets:Change Status": "With Tickets:Manage: change a ticket's status and reopen closed tickets.",
  "Tickets:Manage": "Staff ticket queue: see every player's tickets (read-only on its own). Each staff action also needs its own Tickets permission."
};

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
