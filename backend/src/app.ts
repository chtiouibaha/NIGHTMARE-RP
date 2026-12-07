import express from "express";
import cors from "cors";
import helmet from "helmet";
import { getFrontendOrigin, getTrustProxyHops } from "./config/env.js";
import authRoutes from "./routes/auth.routes.js";
import playerRoutes from "./routes/player.routes.js";
import dashboardRoutes from "./routes/dashboard.routes.js";
import banRoutes from "./routes/ban.routes.js";
import newsRoutes from "./routes/news.routes.js";
import announcementRoutes from "./routes/announcement.routes.js";
import auditRoutes from "./routes/audit.routes.js";
import shopRoutes from "./routes/shop.routes.js";
import whitelistRoutes from "./routes/whitelist.routes.js";
import ticketRoutes from "./routes/ticket.routes.js";
import { errorHandler, notFoundHandler } from "./middleware/error.middleware.js";

// The Express app: middleware, routes and error handlers. Importing it loads no .env file,
// connects to no database and opens no port: server.ts does that. Tests import this file only.
const app = express();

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
app.use("/api/tickets", ticketRoutes);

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

export default app;
