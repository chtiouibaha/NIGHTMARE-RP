import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import { connectDatabase } from "./config/database.js";
import { checkEnvironment, getFrontendOrigin, getTrustProxyHops } from "./config/env.js";
import { seedSystemRoles } from "./services/role-seed.service.js";
import { seedPermissions } from "./services/permission-seed.service.js";
import authRoutes from "./routes/auth.routes.js";
import playerRoutes from "./routes/player.routes.js";
import dashboardRoutes from "./routes/dashboard.routes.js";
import banRoutes from "./routes/ban.routes.js";
import newsRoutes from "./routes/news.routes.js";
import announcementRoutes from "./routes/announcement.routes.js";
import auditRoutes from "./routes/audit.routes.js";
import shopRoutes from "./routes/shop.routes.js";
import { expireDueBans } from "./services/ban.service.js";
import whitelistRoutes from "./routes/whitelist.routes.js";
import { errorHandler, notFoundHandler } from "./middleware/error.middleware.js";


const app = express();
const PORT = Number(process.env.PORT) || 5000;

// How many proxies to trust for the client IP (rate limits). A number, never true.
app.set("trust proxy", getTrustProxyHops());

app.use(helmet());

app.use(
  cors({
    // Normalized origin, the same value requireTrustedOrigin checks.
    origin: getFrontendOrigin(),
    credentials: true
  })
);

app.use(express.json());

app.use("/api/auth", authRoutes);

app.use("/api/players", playerRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/bans", banRoutes);
app.use("/api/news", newsRoutes);
app.use("/api/announcements", announcementRoutes);
app.use("/api/audit-logs", auditRoutes);
app.use("/api/shop", shopRoutes);

app.use("/api/whitelist", whitelistRoutes);

app.get("/", (_req, res) => {
  res.json({
    success: true,
    message: "NIGHTMARE RP API is running",
    version: "1.0.0"
  });
});

app.get("/api/health", (_req, res) => {
  res.status(200).json({
    success: true,
    status: "healthy",
    service: "NIGHTMARE RP Backend",
    timestamp: new Date().toISOString()
  });
});

// Must stay last: unknown paths get a JSON 404, errors a short JSON message.
app.use(notFoundHandler);
app.use(errorHandler);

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
