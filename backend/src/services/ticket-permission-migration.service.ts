import mongoose from "mongoose";

import { DEFAULT_ROLE_PERMISSIONS } from "../constants/default-permissions.js";
import { PERMISSION_DESCRIPTIONS } from "../constants/permissions.js";
import { Permission } from "../models/Permission.js";
import { Role } from "../models/Role.js";
import { toPermissionKey } from "../utils/permission-key.js";

// One-off migration for the support tickets (step T-b). The startup seed only creates missing
// roles and permissions ($setOnInsert), so an existing database keeps its old role permissions.
// This adds the new default Tickets permissions to Admin, Supervisor and Moderator ($addToSet:
// nothing is removed, running it twice changes nothing) and updates the Tickets descriptions in
// the permission catalog. Run by hand with npm run migrate:ticket-permissions; never at startup.

export const TICKET_MIGRATION_ROLES = ["Admin", "Supervisor", "Moderator"] as const;

export interface TicketMigrationReport {
  dryRun: boolean;
  // missing: Tickets permissions the role lacks; added: how many this run added (0 in a dry run).
  roles: { role: string; found: boolean; missing: number; added: number }[];
  // outdated: Tickets catalog entries whose description differs; updated: how many this run changed.
  descriptions: { outdated: number; updated: number };
}

const ticketKeysFor = (role: (typeof TICKET_MIGRATION_ROLES)[number]): string[] =>
  (DEFAULT_ROLE_PERMISSIONS[role].Tickets ?? []).map(action => toPermissionKey("Tickets", action));

const DESCRIBED_KEYS = Object.keys(PERMISSION_DESCRIPTIONS).filter(key => key.startsWith("Tickets:"));

export const migrateTicketPermissions = async ({ dryRun }: { dryRun: boolean }): Promise<TicketMigrationReport> => {
  let report: TicketMigrationReport = { dryRun, roles: [], descriptions: { outdated: 0, updated: 0 } };

  const run = async (session?: mongoose.ClientSession): Promise<void> => {
    // Start again if the transaction is retried.
    report = { dryRun, roles: [], descriptions: { outdated: 0, updated: 0 } };

    for (const role of TICKET_MIGRATION_ROLES) {
      const doc = await Role.findOne({ name: role }).select("permissions").session(session ?? null).lean();
      if (!doc) {
        report.roles.push({ role, found: false, missing: 0, added: 0 });
        continue;
      }

      const missing = ticketKeysFor(role).filter(key => !doc.permissions.includes(key));
      let added = 0;
      if (!dryRun && missing.length) {
        const result = await Role.updateOne(
          { name: role },
          { $addToSet: { permissions: { $each: missing } } },
          { session }
        );
        added = result.modifiedCount ? missing.length : 0;
      }
      report.roles.push({ role, found: true, missing: missing.length, added });
    }

    const entries = await Permission.find({ key: { $in: DESCRIBED_KEYS } }).select("key description").session(session ?? null).lean();
    const outdated = entries.filter(entry => entry.description !== PERMISSION_DESCRIPTIONS[entry.key]);
    report.descriptions.outdated = outdated.length;
    if (!dryRun) {
      for (const entry of outdated) {
        await Permission.updateOne({ key: entry.key }, { $set: { description: PERMISSION_DESCRIPTIONS[entry.key] } }, { session });
        report.descriptions.updated++;
      }
    }
  };

  if (dryRun) {
    await run();
  } else {
    // Every change together, or none (rule 7).
    await mongoose.connection.transaction(session => run(session));
  }

  return report;
};

// The lines the script prints: role names and counts only, never an address or a secret.
export const formatTicketMigrationReport = (report: TicketMigrationReport): string[] => [
  report.dryRun ? "DRY RUN: nothing was changed. Run with --apply to make these changes." : "APPLIED.",
  ...report.roles.map(item =>
    item.found
      ? `${item.role}: ${item.missing} Tickets permission(s) missing, ${item.added} added.`
      : `${item.role}: role not found, skipped (start the server once so it creates the roles).`
  ),
  `Permission catalog: ${report.descriptions.outdated} Tickets description(s) outdated, ${report.descriptions.updated} updated.`
];
