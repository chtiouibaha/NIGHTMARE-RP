import mongoose from "mongoose";
import { beforeEach, describe, expect, it } from "vitest";

import { Ban } from "../src/models/Ban.js";
import { User } from "../src/models/User.js";
import { WhitelistApplication } from "../src/models/WhitelistApplication.js";
import { api, createUser, loginCookie } from "./helpers.js";

// GET /api/players/me/hub: any active, logged-in account, own data only.
// latestApplication is { characterName, status, createdAt, reviewedAt };
// latestBan is { type, status, startsAt, expiresAt, liftedAt }. Nothing else.
const HUB = "/api/players/me/hub";
const id = (value: string) => new mongoose.Types.ObjectId(value);
const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000);
const get = (userId: string) => api().get(HUB).set("Cookie", loginCookie(userId));

let player: string;
let other: string;
let staff: string;

beforeEach(async () => {
  player = await createUser("Citizen");
  other = await createUser("Citizen");
  staff = await createUser("Supervisor");
});

// Raw inserts keep the given createdAt (Mongoose timestamps would replace it).
const insertApplication = (userId: string, minutes: number, extra: Record<string, unknown> = {}) =>
  WhitelistApplication.collection.insertOne({
    userId: id(userId), characterName: `Character ${minutes}`, age: 21,
    experience: "SECRET-ANSWER", scenario: "SECRET-SCENARIO", status: "pending",
    createdAt: minutesAgo(minutes), updatedAt: minutesAgo(minutes), ...extra
  });
const insertBan = (userId: string, minutes: number, extra: Record<string, unknown> = {}) =>
  Ban.collection.insertOne({
    userId: id(userId), reason: "SECRET-REASON", type: "temporary", status: "expired",
    startsAt: minutesAgo(minutes), expiresAt: minutesAgo(minutes - 60), createdBy: id(staff),
    createdAt: minutesAgo(minutes), updatedAt: minutesAgo(minutes), ...extra
  });

describe("GET /api/players/me/hub", () => {
  it("answers 401 without a login cookie", async () => {
    const response = await api().get(HUB);
    expect(response.status).toBe(401);
    expect(response.body.hub).toBeUndefined();
  });

  it("answers 401 when the account no longer exists", async () => {
    const cookie = loginCookie(player);
    await User.deleteOne({ _id: player });
    const response = await api().get(HUB).set("Cookie", cookie);
    expect(response.status).toBe(401);
    expect(response.body.hub).toBeUndefined();
  });

  it("answers 403 'Your account is not active.' for a banned or suspended account", async () => {
    for (const status of ["banned", "suspended"] as const) {
      const userId = await createUser("Citizen", status);
      await insertBan(userId, 10, { status: "active" });
      const response = await get(userId);
      expect(response.status).toBe(403);
      expect(response.body.message).toBe("Your account is not active.");
      expect(response.body.hub).toBeUndefined();
    }
  });

  it("sends null sections and the account creation date when there is no application and no ban", async () => {
    const response = await get(player);
    expect(response.status).toBe(200);
    expect(response.headers["cache-control"]).toBe("no-store");
    const created = (await User.findById(player).lean())!.createdAt;
    expect(response.body).toEqual({
      success: true,
      hub: { account: { createdAt: created.toISOString() }, latestApplication: null, latestBan: null }
    });
  });

  it("sends the newest application and the newest ban, with only the agreed fields", async () => {
    const appCreated = new Date("2026-11-20T10:00:00.000Z");
    const appReviewed = new Date("2026-11-21T09:30:00.000Z");
    const banStarts = new Date("2026-11-25T08:00:00.000Z");
    const banLifted = new Date("2026-11-26T12:00:00.000Z");
    await insertApplication(player, 0, { status: "rejected", createdAt: new Date("2026-10-01T10:00:00.000Z"), reviewedAt: new Date("2026-10-02T10:00:00.000Z"), reviewedBy: id(staff), reviewNotes: "SECRET-NOTES" });
    await insertApplication(player, 0, { characterName: "Newest", status: "approved", createdAt: appCreated, reviewedAt: appReviewed, reviewedBy: id(staff), reviewNotes: "SECRET-NOTES" });
    await insertBan(player, 0, { status: "expired", createdAt: new Date("2026-09-01T10:00:00.000Z") });
    await insertBan(player, 0, { type: "permanent", status: "lifted", startsAt: banStarts, createdAt: banStarts, expiresAt: null, liftedAt: banLifted, liftedBy: id(staff), liftNotes: "SECRET-LIFT" });

    const { hub } = (await get(player)).body;
    expect(Object.keys(hub).sort()).toEqual(["account", "latestApplication", "latestBan"]);
    expect(Object.keys(hub.account)).toEqual(["createdAt"]);
    expect(hub.latestApplication).toEqual({
      characterName: "Newest", status: "approved", createdAt: appCreated.toISOString(), reviewedAt: appReviewed.toISOString()
    });
    expect(hub.latestBan).toEqual({
      type: "permanent", status: "lifted", startsAt: banStarts.toISOString(), expiresAt: null, liftedAt: banLifted.toISOString()
    });
  });

  it("sends a pending application with reviewedAt null and an active temporary ban with its end date", async () => {
    await insertApplication(player, 50);
    const expiresAt = minutesAgo(-600);
    await insertBan(player, 20, { status: "active", expiresAt });
    const { hub } = (await get(player)).body;
    expect(hub.latestApplication.status).toBe("pending");
    expect(hub.latestApplication.reviewedAt).toBeNull();
    expect(hub.latestBan).toMatchObject({ type: "temporary", status: "active", expiresAt: expiresAt.toISOString(), liftedAt: null });
  });

  it("never sends review notes, answers, ban reasons, lift notes or staff ids, even when they exist", async () => {
    await insertApplication(player, 100, { status: "rejected", reviewedAt: minutesAgo(90), reviewedBy: id(staff), reviewNotes: "SECRET-NOTES" });
    await insertBan(player, 200, { status: "lifted", liftedAt: minutesAgo(150), liftedBy: id(staff), liftNotes: "SECRET-LIFT" });
    const response = await get(player);
    expect(response.status).toBe(200);
    const text = response.text;
    for (const secret of ["SECRET-NOTES", "SECRET-ANSWER", "SECRET-SCENARIO", "SECRET-REASON", "SECRET-LIFT", staff]) {
      expect(text).not.toContain(secret);
    }
    for (const key of ["reviewNotes", "reviewedBy", "reviewer", "experience", "scenario", "age", "reason", "liftNotes", "liftedBy", "createdBy", "userId", "_id", "id", "discordId"]) {
      expect(text).not.toContain(`"${key}"`);
    }
  });

  it("sends only your own data: another player's newer application and ban never appear", async () => {
    await insertApplication(player, 300, { characterName: "Mine" });
    await insertBan(player, 300, { type: "permanent" });
    await insertApplication(other, 10, { characterName: "Not mine" });
    await insertBan(other, 10, { type: "temporary", status: "active" });

    const mine = (await get(player)).body.hub;
    expect(mine.latestApplication.characterName).toBe("Mine");
    expect(mine.latestBan.type).toBe("permanent");

    const theirs = (await get(other)).body.hub;
    expect(theirs.latestApplication.characterName).toBe("Not mine");
    expect(theirs.latestBan.status).toBe("active");
  });

  it("ignores any id in the query: the id comes only from the login cookie", async () => {
    await insertApplication(other, 10, { characterName: "Not mine" });
    const response = await api().get(`${HUB}?userId=${other}&id=${other}`).set("Cookie", loginCookie(player));
    expect(response.status).toBe(200);
    expect(response.body.hub.latestApplication).toBeNull();
  });

  it("has no route that takes another player's id", async () => {
    await insertApplication(other, 10, { characterName: "Not mine" });
    const response = await api().get(`/api/players/${other}/hub`).set("Cookie", loginCookie(player));
    expect(response.status).toBe(404);
    expect(response.text).not.toContain("Not mine");
  });

  it("works for staff and Owner accounts too, with their own data", async () => {
    const owner = await createUser("Owner");
    await insertApplication(player, 10);
    for (const userId of [staff, owner]) {
      const response = await get(userId);
      expect(response.status).toBe(200);
      expect(response.body.hub.latestApplication).toBeNull();
      expect(response.body.hub.latestBan).toBeNull();
    }
  });
});
