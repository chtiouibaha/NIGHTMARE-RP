import "dotenv/config";
import mongoose from "mongoose";

import {
  formatTicketMigrationReport,
  migrateTicketPermissions
} from "../services/ticket-permission-migration.service.js";

// npm run migrate:ticket-permissions              -> dry run: prints counts, changes nothing
// npm run migrate:ticket-permissions -- --apply   -> real run (idempotent: a second run adds nothing)
// Reads MONGODB_URI from the environment. Prints role names and counts only: never the address,
// never a secret, never an error message that could contain the address.

const args = process.argv.slice(2);
const apply = args.includes("--apply");

const main = async (): Promise<void> => {
  if (args.some(arg => arg !== "--apply")) {
    console.error("Usage: npm run migrate:ticket-permissions [-- --apply]");
    process.exitCode = 1;
    return;
  }

  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error("MONGODB_URI is not set.");
    process.exitCode = 1;
    return;
  }

  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
  } catch (error) {
    console.error(`Could not connect to MongoDB (${(error as Error).name}).`);
    process.exitCode = 1;
    return;
  }

  try {
    const report = await migrateTicketPermissions({ dryRun: !apply });
    for (const line of formatTicketMigrationReport(report)) console.log(line);
  } catch (error) {
    console.error(`Migration failed (${(error as Error).name}).${apply ? " Nothing was changed: the run is one transaction." : ""}`);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
};

void main();
