import mongoose from "mongoose";
import { beforeEach, describe, expect, it } from "vitest";

import { AuditLog } from "../src/models/AuditLog.js";
import { User } from "../src/models/User.js";
import { UserPermission } from "../src/models/UserPermission.js";
import { ORIGIN, api, createUser, loginCookie } from "./helpers.js";

// PATCH /api/players/:id/role: requireTrustedOrigin, authenticate, Roles & Permissions:Manage, then the Owner-only rule.
let owner: string;
let citizen: string;

const changeRole = (actor: string | null, target: string, body: unknown, origin: string | null = ORIGIN) => {
  const call = api().patch(`/api/players/${target}/role`).send(body as object);
  if (origin) call.set("Origin", origin);
  if (actor) call.set("Cookie", loginCookie(actor));
  return call;
};
const roleOf = async (id: string) => (await User.findById(id).lean())?.role;
const auditCount = () => AuditLog.countDocuments({ actionType: "player.role_changed" });

beforeEach(async () => {
  owner = await createUser("Owner");
  citizen = await createUser("Citizen");
});

describe("Owner-only role change", () => {
  it("lets the Owner change a role, and records old and new role in one audit entry", async () => {
    const response = await changeRole(owner, citizen, { role: "Moderator" });
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ success: true, role: "Moderator" });
    expect(await roleOf(citizen)).toBe("Moderator");
    const entries = await AuditLog.find({ actionType: "player.role_changed" }).lean();
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ actorRole: "Owner", targetType: "User", targetId: citizen });
    expect(entries[0].actorId?.toString()).toBe(owner);
    expect(Object.fromEntries(Object.entries(entries[0].previousValues ?? {}))).toEqual({ role: "Citizen" });
    expect(Object.fromEntries(Object.entries(entries[0].newValues ?? {}))).toEqual({ role: "Moderator" });
  });

  it("answers 200 without an audit entry when the role does not change", async () => {
    const response = await changeRole(owner, citizen, { role: "Citizen" });
    expect(response.status).toBe(200);
    expect(await auditCount()).toBe(0);
  });

  it("refuses a request without the trusted Origin, before anything else", async () => {
    for (const origin of [null, "https://evil.example"]) {
      const response = await changeRole(owner, citizen, { role: "Moderator" }, origin);
      expect(response.status).toBe(403);
      expect(response.body).toEqual({ success: false, message: "Untrusted request origin." });
    }
    expect(await roleOf(citizen)).toBe("Citizen");
  });

  it("refuses a visitor who is not logged in", async () => {
    const response = await changeRole(null, citizen, { role: "Moderator" });
    expect(response.status).toBe(401);
    expect(await roleOf(citizen)).toBe("Citizen");
  });

  it("refuses a Supervisor at the permission check", async () => {
    const supervisor = await createUser("Supervisor");
    const response = await changeRole(supervisor, citizen, { role: "Moderator" });
    expect(response.status).toBe(403);
    expect(response.body.message).toBe("You do not have permission to perform this action");
    expect(await roleOf(citizen)).toBe("Citizen");
  });

  it("refuses a non-Owner even when an override grants Roles & Permissions:Manage", async () => {
    const supervisor = await createUser("Supervisor");
    await UserPermission.create({ userId: supervisor, permissionKey: "Roles & Permissions:Manage", effect: "allow" });
    const response = await changeRole(supervisor, citizen, { role: "Admin" });
    expect(response.status).toBe(403);
    expect(response.body).toEqual({ success: false, message: "Only the Owner can change roles." });
    expect(await roleOf(citizen)).toBe("Citizen");
    expect(await auditCount()).toBe(0);
  });

  it("never lets anyone change their own role", async () => {
    const response = await changeRole(owner, owner, { role: "Citizen" });
    expect(response.status).toBe(403);
    expect(response.body).toEqual({ success: false, message: "You cannot change your own role." });
    expect(await roleOf(owner)).toBe("Owner");
  });

  it("never changes another Owner's role", async () => {
    const otherOwner = await createUser("Owner");
    const response = await changeRole(owner, otherOwner, { role: "Citizen" });
    expect(response.status).toBe(403);
    expect(response.body).toEqual({ success: false, message: "An Owner's role cannot be changed." });
    expect(await roleOf(otherOwner)).toBe("Owner");
    expect(await auditCount()).toBe(0);
  });

  it("answers 404 for an unknown player", async () => {
    const response = await changeRole(owner, new mongoose.Types.ObjectId().toString(), { role: "Moderator" });
    expect(response.status).toBe(404);
    expect(response.body).toEqual({ success: false, message: "Player not found." });
  });

  it("refuses Owner as a target role, unknown roles and extra fields", async () => {
    for (const body of [{ role: "Owner" }, { role: "King" }, {}, { role: "Moderator", accountStatus: "active" }]) {
      const response = await changeRole(owner, citizen, body);
      expect(response.status, JSON.stringify(body)).toBe(400);
      expect(response.body).toEqual({ success: false, message: "Invalid role." });
    }
    expect(await roleOf(citizen)).toBe("Citizen");
  });
});
