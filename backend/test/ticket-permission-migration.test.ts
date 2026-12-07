import { describe, expect, it } from "vitest";

import { Permission } from "../src/models/Permission.js";
import { Role, type UserRole } from "../src/models/Role.js";
import {
  formatTicketMigrationReport,
  migrateTicketPermissions
} from "../src/services/ticket-permission-migration.service.js";

// npm run migrate:ticket-permissions: adds the new default Tickets permissions to Admin, Supervisor
// and Moderator in a database seeded before T-b. The test database is the in-memory one (test/setup.ts).
const TICKET_KEYS = {
  Admin: ["Tickets:View", "Tickets:Manage"],
  Supervisor: ["Tickets:View", "Tickets:Reply", "Tickets:Assign", "Tickets:Change Status", "Tickets:Close", "Tickets:Manage"],
  Moderator: ["Tickets:View", "Tickets:Reply", "Tickets:Change Status", "Tickets:Close", "Tickets:Manage"]
} as const;

// A database seeded before T-b: no Tickets permissions for staff, old catalog descriptions,
// plus one change the Owner made by hand that the migration must keep.
const seedOldDatabase = async () => {
  for (const role of ["Admin", "Supervisor", "Moderator"] as const) {
    await Role.updateOne({ name: role }, { $pull: { permissions: { $in: [...TICKET_KEYS[role]] } } });
  }
  await Role.updateOne({ name: "Moderator" }, { $addToSet: { permissions: "Shop:Edit" } });
  await Permission.updateMany({ key: /^Tickets:/ }, { $set: { description: "old description" } });
};
const permissionsOf = async (role: UserRole) => (await Role.findOne({ name: role }).lean())!.permissions;

describe("ticket permission migration", () => {
  it("dry run: reports what is missing and changes nothing", async () => {
    await seedOldDatabase();
    const before = { roles: await Role.find().lean(), permissions: await Permission.find().lean() };
    const report = await migrateTicketPermissions({ dryRun: true });
    expect(report.roles).toEqual([
      { role: "Admin", found: true, missing: 2, added: 0 },
      { role: "Supervisor", found: true, missing: 6, added: 0 },
      { role: "Moderator", found: true, missing: 5, added: 0 }
    ]);
    expect(report.descriptions).toEqual({ outdated: 7, updated: 0 });
    expect(await Role.find().lean()).toEqual(before.roles);
    expect(await Permission.find().lean()).toEqual(before.permissions);
    expect(formatTicketMigrationReport(report)[0]).toBe("DRY RUN: nothing was changed. Run with --apply to make these changes.");
  });

  it("real run: adds the missing keys and descriptions, keeps everything else, and a second run adds nothing", async () => {
    await seedOldDatabase();
    const citizenBefore = await permissionsOf("Citizen");
    const ownerBefore = await permissionsOf("Owner");

    const first = await migrateTicketPermissions({ dryRun: false });
    expect(first.roles.map(item => [item.role, item.missing, item.added])).toEqual([["Admin", 2, 2], ["Supervisor", 6, 6], ["Moderator", 5, 5]]);
    expect(first.descriptions).toEqual({ outdated: 7, updated: 7 });
    for (const role of ["Admin", "Supervisor", "Moderator"] as const) {
      expect(await permissionsOf(role)).toEqual(expect.arrayContaining([...TICKET_KEYS[role]]));
    }
    expect(await permissionsOf("Moderator")).toContain("Shop:Edit"); // a hand-made change is kept
    expect(await permissionsOf("Admin")).not.toContain("Tickets:Reply"); // Admin stays read-only
    expect(await permissionsOf("Citizen")).toEqual(citizenBefore);
    expect(await permissionsOf("Owner")).toEqual(ownerBefore);
    expect((await Permission.findOne({ key: "Tickets:Manage" }).lean())!.description).toMatch(/^Staff ticket queue/);

    const rolesAfterFirst = await Role.find().lean();
    const second = await migrateTicketPermissions({ dryRun: false });
    expect(second.roles.map(item => [item.role, item.missing, item.added])).toEqual([["Admin", 0, 0], ["Supervisor", 0, 0], ["Moderator", 0, 0]]);
    expect(second.descriptions).toEqual({ outdated: 0, updated: 0 });
    expect((await Role.find().lean()).map(role => role.permissions)).toEqual(rolesAfterFirst.map(role => role.permissions));
    for (const role of ["Admin", "Supervisor", "Moderator"] as const) {
      const keys = await permissionsOf(role);
      expect(new Set(keys).size).toBe(keys.length); // no duplicates
    }
  });

  it("skips a role that does not exist yet", async () => {
    await Role.deleteOne({ name: "Admin" });
    const report = await migrateTicketPermissions({ dryRun: false });
    expect(report.roles[0]).toEqual({ role: "Admin", found: false, missing: 0, added: 0 });
    expect(await Role.exists({ name: "Admin" })).toBeNull();
  });

  it("prints role names and counts only", async () => {
    await seedOldDatabase();
    const lines = formatTicketMigrationReport(await migrateTicketPermissions({ dryRun: true }));
    expect(lines).toEqual([
      "DRY RUN: nothing was changed. Run with --apply to make these changes.",
      "Admin: 2 Tickets permission(s) missing, 0 added.",
      "Supervisor: 6 Tickets permission(s) missing, 0 added.",
      "Moderator: 5 Tickets permission(s) missing, 0 added.",
      "Permission catalog: 7 Tickets description(s) outdated, 0 updated."
    ]);
    expect(lines.join("\n")).not.toMatch(/mongodb|127\.0\.0\.1|password|uri/i);
  });
});
