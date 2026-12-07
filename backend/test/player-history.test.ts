import mongoose from "mongoose";
import { beforeEach, describe, expect, it } from "vitest";

import { AuditLog } from "../src/models/AuditLog.js";
import { Ban } from "../src/models/Ban.js";
import { User } from "../src/models/User.js";
import { UserPermission } from "../src/models/UserPermission.js";
import { WhitelistApplication } from "../src/models/WhitelistApplication.js";
import { api, createUser, loginCookie } from "./helpers.js";

// GET /api/players/:id/history: Players:View, then Whitelist Applications:View, Bans:View and
// Audit Logs:View per section. Non-Owners never see player.role_changed.
const id = (value: string) => new mongoose.Types.ObjectId(value);
const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000);
const get = (viewer: string, playerId: string) => api().get(`/api/players/${playerId}/history`).set("Cookie", loginCookie(viewer));

let owner: string;
let supervisor: string;
let admin: string;
let player: string;
let other: string;

beforeEach(async () => {
  owner = await createUser("Owner");
  supervisor = await createUser("Supervisor");
  admin = await createUser("Admin");
  player = await createUser("Citizen");
  other = await createUser("Citizen");
});

// Raw inserts keep the given createdAt (Mongoose timestamps would replace it).
const insertApplications = (count: number, userId = player) => WhitelistApplication.collection.insertMany(
  Array.from({ length: count }, (_, index) => ({
    userId: id(userId), characterName: `Character ${index}`, age: 21, experience: "SECRET-ANSWER", scenario: "SECRET-SCENARIO",
    status: "rejected", reviewNotes: "SECRET-NOTES", reviewedBy: id(supervisor), reviewedAt: minutesAgo(index),
    createdAt: minutesAgo(1000 + index), updatedAt: minutesAgo(index)
  }))
);
const insertBans = (count: number, userId = player) => Ban.collection.insertMany(
  Array.from({ length: count }, (_, index) => ({
    userId: id(userId), reason: `Reason ${index}`, type: "temporary", status: "expired", startsAt: minutesAgo(2000 + index),
    expiresAt: minutesAgo(1500 + index), createdBy: id(supervisor), liftNotes: "SECRET-LIFT",
    createdAt: minutesAgo(2000 + index), updatedAt: minutesAgo(1500 + index)
  }))
);
const insertAudit = (entries: { actionType: string; targetType: string; targetId: string; actorId?: string; minutes: number }[]) =>
  AuditLog.collection.insertMany(entries.map(entry => ({
    ...(entry.actorId ? { actorId: id(entry.actorId) } : {}),
    actorRole: entry.actorId === owner ? "Owner" : "Supervisor",
    actionType: entry.actionType, targetType: entry.targetType, targetId: entry.targetId,
    description: "SECRET-DESCRIPTION",
    previousValues: { role: "SECRET-VALUE" }, newValues: { role: "SECRET-VALUE" },
    createdAt: minutesAgo(entry.minutes)
  })));

// A small history: two applications, two bans, and audit events about them and about the player,
// plus events about another player that must never appear.
const seedHistory = async () => {
  const [rejected, pending] = await WhitelistApplication.create([
    { userId: player, characterName: "Alex Morgan", age: 21, experience: "SECRET-ANSWER", scenario: "SECRET-SCENARIO", status: "rejected", reviewNotes: "SECRET-NOTES", reviewedBy: supervisor, reviewedAt: minutesAgo(50) },
    { userId: player, characterName: "Alex Morgan II", age: 22, experience: "SECRET-ANSWER", scenario: "SECRET-SCENARIO", status: "pending" }
  ]);
  const [lifted, active] = await Ban.create([
    { userId: player, reason: "Fail RP", type: "temporary", status: "lifted", expiresAt: minutesAgo(-60), createdBy: supervisor, liftedBy: owner, liftedAt: minutesAgo(30), liftNotes: "SECRET-LIFT" },
    { userId: player, reason: "Cheating", type: "permanent", status: "active", createdBy: supervisor }
  ]);
  const otherBan = await Ban.create({ userId: other, reason: "Other", type: "permanent", status: "active", createdBy: supervisor });
  await insertAudit([
    { actionType: "application.rejected", targetType: "Application", targetId: rejected._id.toString(), actorId: supervisor, minutes: 50 },
    { actionType: "ban.created", targetType: "Ban", targetId: lifted._id.toString(), actorId: supervisor, minutes: 40 },
    { actionType: "ban.lifted", targetType: "Ban", targetId: lifted._id.toString(), actorId: owner, minutes: 30 },
    { actionType: "player.role_changed", targetType: "User", targetId: player, actorId: owner, minutes: 20 },
    { actionType: "ban.created", targetType: "Ban", targetId: active._id.toString(), minutes: 10 },
    // About another player: never in this history.
    { actionType: "ban.created", targetType: "Ban", targetId: otherBan._id.toString(), actorId: supervisor, minutes: 5 },
    { actionType: "player.role_changed", targetType: "User", targetId: other, actorId: owner, minutes: 4 }
  ]);
  return { rejected, pending, lifted, active };
};

describe("GET /api/players/:id/history: access", () => {
  it("answers 401 without login", async () => {
    const response = await api().get(`/api/players/${player}/history`);
    expect(response.status).toBe(401);
  });

  it("answers 403 without Players:View", async () => {
    const citizen = await createUser("Citizen");
    const response = await get(citizen, player);
    expect(response.status).toBe(403);
    expect(response.body).toEqual({ success: false, message: "You do not have permission to perform this action" });
  });

  it("answers 400 on an invalid id and 404 on an unknown player", async () => {
    const invalid = await get(owner, "not-an-id");
    expect(invalid.status).toBe(400);
    expect(invalid.body).toEqual({ success: false, message: "Invalid player id." });
    const unknown = await get(owner, new mongoose.Types.ObjectId().toString());
    expect(unknown.status).toBe(404);
    expect(unknown.body).toEqual({ success: false, message: "Player not found." });
  });

  it("answers an empty history for a player with no records, without caching", async () => {
    const response = await get(supervisor, player);
    expect(response.status).toBe(200);
    expect(response.headers["cache-control"]).toBe("no-store");
    const empty = { items: [], total: 0, hasMore: false };
    expect(response.body).toEqual({ success: true, history: { applications: empty, bans: empty, audit: empty } });
  });
});

describe("GET /api/players/:id/history: content", () => {
  it("lists the player's applications, bans and audit events, newest first, with only short facts", async () => {
    const { rejected, pending, lifted, active } = await seedHistory();
    const { history } = (await get(owner, player)).body;

    expect(history.applications.total).toBe(2);
    expect(history.applications.items.map((item: { id: string }) => item.id)).toEqual([pending._id.toString(), rejected._id.toString()]);
    expect(history.applications.items[1]).toEqual({
      id: rejected._id.toString(), status: "rejected", characterName: "Alex Morgan",
      createdAt: rejected.createdAt.toISOString(), reviewedAt: rejected.reviewedAt!.toISOString(), reviewer: expect.any(String)
    });
    expect(history.applications.items[0].reviewer).toBeNull();

    expect(history.bans.total).toBe(2);
    expect(history.bans.items.map((item: { id: string }) => item.id)).toEqual([active._id.toString(), lifted._id.toString()]);
    expect(Object.keys(history.bans.items[1]).sort()).toEqual(["expiresAt", "id", "liftedAt", "reason", "startsAt", "status", "type"]);
    expect(history.bans.items[1]).toMatchObject({ reason: "Fail RP", type: "temporary", status: "lifted" });

    expect(history.audit.total).toBe(5);
    expect(history.audit.items.map((item: { action: string }) => item.action)).toEqual([
      "ban.created", "player.role_changed", "ban.lifted", "ban.created", "application.rejected"
    ]);
    expect(history.audit.items[0]).toMatchObject({ isSystem: true, actorName: null });
    expect(Object.keys(history.audit.items[1]).sort()).toEqual(["action", "actorName", "createdAt", "id", "isSystem"]);
  });

  it("names the reviewer and the actors by their current display name", async () => {
    await seedHistory();
    const { history } = (await get(owner, player)).body;
    const names = new Map((await User.find({ _id: { $in: [owner, supervisor] } }).lean()).map(user => [user._id.toString(), user.displayName]));
    expect(history.applications.items[1].reviewer).toBe(names.get(supervisor));
    expect(history.audit.items.find((item: { action: string }) => item.action === "ban.lifted").actorName).toBe(names.get(owner));
  });

  it("never sends application answers, review notes, lift notes, audit descriptions or audit values", async () => {
    await seedHistory();
    await insertApplications(3);
    await insertBans(3);
    const body = (await get(owner, player)).body;
    const text = JSON.stringify(body);
    for (const secret of ["SECRET-ANSWER", "SECRET-SCENARIO", "SECRET-NOTES", "SECRET-LIFT", "SECRET-DESCRIPTION", "SECRET-VALUE"]) expect(text).not.toContain(secret);
    const keys = new Set<string>();
    const walk = (value: unknown): void => {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === "object") for (const [key, inner] of Object.entries(value)) { keys.add(key); walk(inner); }
    };
    walk(body);
    for (const key of ["experience", "scenario", "age", "reviewNotes", "liftNotes", "liftedBy", "createdBy", "description", "previousValues", "newValues", "actorRole", "targetId", "userId"]) expect(keys.has(key), key).toBe(false);
  });
});

describe("GET /api/players/:id/history: player.role_changed is Owner-only", () => {
  it("is in the Owner's list and count, and in no non-Owner's list or count", async () => {
    await seedHistory();
    await insertAudit([
      { actionType: "player.role_changed", targetType: "User", targetId: player, actorId: owner, minutes: 3 },
      { actionType: "player.role_changed", targetType: "User", targetId: player, actorId: owner, minutes: 2 }
    ]);
    const ownerAudit = (await get(owner, player)).body.history.audit;
    expect(ownerAudit.total).toBe(7);
    expect(ownerAudit.items.filter((item: { action: string }) => item.action === "player.role_changed")).toHaveLength(3);

    for (const viewer of [supervisor, admin]) {
      const audit = (await get(viewer, player)).body.history.audit;
      expect(audit.total).toBe(4);
      expect(audit.items).toHaveLength(4);
      expect(audit.items.map((item: { action: string }) => item.action)).not.toContain("player.role_changed");
    }
  });

  it("follows the viewer's role in the database, not a permission override", async () => {
    await seedHistory();
    // Even with every permission granted by override, a Supervisor is not the Owner.
    await UserPermission.create({ userId: supervisor, permissionKey: "Roles & Permissions:Manage", effect: "allow" });
    const audit = (await get(supervisor, player)).body.history.audit;
    expect(audit.items.map((item: { action: string }) => item.action)).not.toContain("player.role_changed");
  });
});

describe("GET /api/players/:id/history: per-section permissions", () => {
  const SECTIONS = [
    ["applications", "Whitelist Applications:View"],
    ["bans", "Bans:View"],
    ["audit", "Audit Logs:View"]
  ] as const;

  for (const [hidden, permission] of SECTIONS) {
    it(`sends ${hidden} as null without ${permission}, and the other sections as usual`, async () => {
      await seedHistory();
      await UserPermission.create({ userId: supervisor, permissionKey: permission, effect: "deny" });
      const response = await get(supervisor, player);
      expect(response.status).toBe(200);
      for (const [name] of SECTIONS) {
        if (name === hidden) expect(response.body.history[name], name).toBeNull();
        else expect(response.body.history[name].total, name).toBeGreaterThan(0);
      }
    });
  }

  it("sends every section as null to a viewer with Players:View only", async () => {
    await seedHistory();
    const viewer = await createUser("Citizen");
    await UserPermission.create({ userId: viewer, permissionKey: "Players:View", effect: "allow" });
    const response = await get(viewer, player);
    expect(response.status).toBe(200);
    expect(response.body.history).toEqual({ applications: null, bans: null, audit: null });
  });
});

describe("GET /api/players/:id/history: at most 50 per section", () => {
  it("sends the newest 50 with hasMore and the true total when there are 55", async () => {
    await insertApplications(55);
    await insertBans(55);
    const bans = await Ban.find({ userId: player }).select("_id").lean();
    await insertAudit(bans.map((ban, index) => ({ actionType: "ban.expired", targetType: "Ban", targetId: ban._id.toString(), minutes: index })));

    const { history } = (await get(owner, player)).body;
    for (const name of ["applications", "bans", "audit"] as const) {
      expect(history[name].items, name).toHaveLength(50);
      expect(history[name].total, name).toBe(55);
      expect(history[name].hasMore, name).toBe(true);
      const dates = history[name].items.map((item: { createdAt?: string; startsAt?: string }) => Date.parse(item.createdAt ?? item.startsAt!));
      expect(dates, name).toEqual([...dates].sort((a, b) => b - a));
    }
    // Newest first: index 0 is the most recent in every insert above.
    expect(history.applications.items[0].characterName).toBe("Character 0");
    expect(history.bans.items[0].reason).toBe("Reason 0");
  });

  it("says hasMore false at exactly 50", async () => {
    await insertBans(50);
    const { bans } = (await get(owner, player)).body.history;
    expect(bans).toMatchObject({ total: 50, hasMore: false });
    expect(bans.items).toHaveLength(50);
  });

  it("finds audit events about bans beyond the first 50", async () => {
    await insertBans(55);
    const oldest = await Ban.findOne({ userId: player }).sort({ createdAt: 1 }).lean();
    await insertAudit([{ actionType: "ban.expired", targetType: "Ban", targetId: oldest!._id.toString(), minutes: 1 }]);
    expect((await get(owner, player)).body.history.audit.total).toBe(1);
  });

  it("has the indexes the history reads with", async () => {
    const banIndexes = Object.keys(await Ban.collection.indexInformation());
    const applicationIndexes = Object.keys(await WhitelistApplication.collection.indexInformation());
    expect(banIndexes).toContain("userId_1_createdAt_-1");
    expect(applicationIndexes).toContain("userId_1_createdAt_-1");
  });
});
