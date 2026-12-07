import "dotenv/config";
import app from "./app.js";
import { connectDatabase } from "./config/database.js";
import { checkEnvironment } from "./config/env.js";
import { seedSystemRoles } from "./services/role-seed.service.js";
import { seedPermissions } from "./services/permission-seed.service.js";
import { expireDueBans } from "./services/ban.service.js";

// Startup: settings check, database, seeding, the ban-expiry timer and the port. The app itself is in app.ts.
const PORT = Number(process.env.PORT) || 5000;

const startServer = async (): Promise<void> => {
  // Refuse to start with missing or unsafe settings (clear message, no stack trace).
  try {
    checkEnvironment();
  } catch (error) {
    console.error(`Failed to start NIGHTMARE RP Backend.\n${(error as Error).message}`);
    process.exit(1);
  }

  try {
    await connectDatabase();
    await seedSystemRoles();
    await seedPermissions();
    // End finished temporary bans now and then every minute.
    await expireDueBans();
    setInterval(() => {
      expireDueBans().catch(error => console.error("Ban expiry failed:", error));
    }, 60_000);
    app.listen(PORT, () => {
      console.log("----------------------------------");
      console.log(" NIGHTMARE RP BACKEND");
      console.log("----------------------------------");
      console.log(`Server running: http://localhost:${PORT}`);
      console.log(`Health check: http://localhost:${PORT}/api/health`);
    });
  } catch (error) {
    console.error("Failed to start NIGHTMARE RP Backend:", error);
    process.exit(1);
  }
};

void startServer();
