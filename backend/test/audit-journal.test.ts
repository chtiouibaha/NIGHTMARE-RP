import mongoose from "mongoose";
import { beforeEach, describe, expect, it } from "vitest";

import { AuditLog } from "../src/models/AuditLog.js";
import { api, createUser, loginCookie } from "./helpers.js";

// GET /api/audit-logs (Audit Logs:View, 200 per page, hasMore). It shares visibleAuditFilter with the
// player history: only the Owner sees player.role_changed, in the page and in what hasMore counts.
let owner: string;
let supervisor: string;
let admin: string;

const journal = (viewer: string, page = 1) => api().get(`/api/audit-logs?page=${page}`).set("Cookie", loginCookie(viewer));
const insert = (actionType: string, count: number, startMinutes = 0) => AuditLog.collection.insertMany(
  Array.from({ length: count }, (_, index) => ({
    actorId: new mongoose.Types.ObjectId(owner),
    actorRole: "Owner",
    actionType,
    targetType: actionType === "player.role_changed" ? "User" : "Ban",
    targetId: new mongoose.Types.ObjectId().toString(),
    description: actionType,
    createdAt: new Date(Date.now() - (startMinutes + index) * 60_000)
  }))
);
const actions = (body: { logs: { actionType: string }[] }) => body.logs.map(log => log.actionType);

beforeEach(async () => {
  owner = await createUser("Owner");
  supervisor = await createUser("Supervisor");
  admin = await createUser("Admin");
});

describe("GET /api/audit-logs: player.role_changed is Owner-only", () => {
  it("shows role changes to the Owner and hides them from staff with Audit Logs:View", async () => {
    await insert("player.role_changed", 3);
    await insert("ban.created", 2, 10);

    const ownerPage = (await journal(owner)).body;
    expect(ownerPage.logs).toHaveLength(5);
    expect(actions(ownerPage).filter(action => action === "player.role_changed")).toHaveLength(3);

    for (const viewer of [supervisor, admin]) {
      const response = await journal(viewer);
      expect(response.status).toBe(200);
      expect(response.body.logs).toHaveLength(2);
      expect(actions(response.body)).not.toContain("player.role_changed");
      expect(response.body.hasMore).toBe(false);
    }
  });

  it("does not count hidden role changes toward a full page or hasMore", async () => {
    // 200 visible entries (one full page) and 5 role changes, newest first.
    await insert("player.role_changed", 5);
    await insert("ban.created", 200, 10);

    const ownerPage = (await journal(owner)).body;
    expect(ownerPage.logs).toHaveLength(200);
    expect(ownerPage.hasMore).toBe(true);
    expect((await journal(owner, 2)).body.logs).toHaveLength(5);

    const staffPage = (await journal(supervisor)).body;
    expect(staffPage.logs).toHaveLength(200);
    expect(actions(staffPage)).not.toContain("player.role_changed");
    expect(staffPage.hasMore).toBe(false);
    expect((await journal(supervisor, 2)).body.logs).toEqual([]);
  });
});
