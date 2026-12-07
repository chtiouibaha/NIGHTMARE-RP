import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, inject, vi } from "vitest";

import { assertLocalMongoUri } from "./local-only.js";

// Runs before every test file, before the file imports any app code.
// Fixed test values: nothing comes from .env (no test imports dotenv or server.ts).
Object.assign(process.env, {
  NODE_ENV: "test",
  JWT_ACCESS_SECRET: "test-only-secret-not-used-anywhere-else-0123456789",
  JWT_ISSUER: "nightmare-rp-test",
  JWT_AUDIENCE: "nightmare-rp-test-web",
  FRONTEND_URL: "http://localhost:4200",
  TRUST_PROXY_HOPS: "0",
  DISCORD_CLIENT_ID: "test-client-id",
  DISCORD_CLIENT_SECRET: "test-client-secret",
  DISCORD_REDIRECT_URI: "http://localhost:5000/api/auth/discord/callback"
});

const uri = inject("mongoUri");
assertLocalMongoUri(uri);
process.env.MONGODB_URI = uri;

// Hard stop, second layer: every mongoose.connect in the test run is checked, so even
// a call to the app's own connectDatabase() could only reach the local test server.
const realConnect = mongoose.connect.bind(mongoose);
mongoose.connect = ((target: string, options?: mongoose.ConnectOptions) => {
  assertLocalMongoUri(target);
  return realConnect(target, options);
}) as typeof mongoose.connect;

beforeAll(async () => {
  await mongoose.connect(uri, { dbName: "nightmare_rp_test" });

  if (mongoose.connection.host !== "127.0.0.1") {
    throw new Error("Tests refuse to run: connected to a host other than 127.0.0.1.");
  }

  await mongoose.connection.syncIndexes();
});

beforeEach(async () => {
  // Every test starts from an empty database with the default roles and permissions.
  await Promise.all(Object.values(mongoose.connection.collections).map(collection => collection.deleteMany({})));

  const { seedSystemRoles } = await import("../src/services/role-seed.service.js");
  const { seedPermissions } = await import("../src/services/permission-seed.service.js");
  const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
  await seedSystemRoles();
  await seedPermissions();
  log.mockRestore();

  // No request may leave the machine: a test that needs Discord replaces fetch itself.
  vi.stubGlobal("fetch", vi.fn(async () => {
    throw new Error("Network access is disabled in tests.");
  }));
});

afterAll(async () => {
  vi.unstubAllGlobals();
  await mongoose.disconnect();
});
