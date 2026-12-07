import mongoose from "mongoose";
import { beforeEach, describe, expect, it } from "vitest";

import { AuditLog } from "../src/models/AuditLog.js";
import { Ticket } from "../src/models/Ticket.js";
import { User } from "../src/models/User.js";
import { UserPermission } from "../src/models/UserPermission.js";
import { ORIGIN, api, createUser, loginCookie } from "./helpers.js";

// Staff side of the support tickets (/api/tickets/manage).
// Tickets:Manage is the gate; each action also needs its own permission; staff never act on their own ticket.
const MANAGE = "/api/tickets/manage";
const SUBJECT = "SECRET-SUBJECT lost car";
const BODY = "SECRET-BODY my car vanished after the restart";

let owner: string;
let supervisor: string;
let moderator: string;
let admin: string;
let player: string;

beforeEach(async () => {
  owner = await createUser("Owner");
  supervisor = await createUser("Supervisor");
  moderator = await createUser("Moderator");
  admin = await createUser("Admin");
  player = await createUser("Citizen");
});

const get = (userId: string, path = MANAGE) => api().get(path).set("Cookie", loginCookie(userId));
const send = (method: "post" | "patch", userId: string, path: string, body: object = {}) =>
  api()[method](path).set("Origin", ORIGIN).set("Cookie", loginCookie(userId)).send(body);
const openTicket = async (userId = player, subject = SUBJECT, body = BODY) => {
  const response = await send("post", userId, "/api/tickets/mine", { subject, category: "bug", message: body });
  expect(response.status, JSON.stringify(response.body)).toBe(201);
  return response.body.id as string;
};
const reply = (userId: string, id: string, message = "We are on it.") => send("post", userId, `${MANAGE}/${id}/replies`, { message });
const setStatus = (userId: string, id: string, status: string) => send("patch", userId, `${MANAGE}/${id}/status`, { status });
const assign = (userId: string, id: string, assigneeId: string | null) => send("patch", userId, `${MANAGE}/${id}/assign`, { assigneeId });
const close = (userId: string, id: string) => send("post", userId, `${MANAGE}/${id}/close`);
const NO_RIGHTS = { reply: false, changeStatus: false, assign: false, close: false };

describe("the Tickets:Manage gate", () => {
  it("answers 401 without a login cookie", async () => {
    const id = new mongoose.Types.ObjectId().toString();
    expect((await api().get(MANAGE)).status).toBe(401);
    expect((await api().get(`${MANAGE}/${id}`)).status).toBe(401);
    expect((await api().post(`${MANAGE}/${id}/replies`).set("Origin", ORIGIN).send({ message: "x" })).status).toBe(401);
  });

  it("refuses a player who has View, Reply and Close but not Manage, on every staff route", async () => {
    const id = await openTicket(await createUser("Whitelisted Citizen"));
    for (const response of [
      await get(player),
      await get(player, `${MANAGE}/${id}`),
      await reply(player, id),
      await setStatus(player, id, "answered"),
      await assign(player, id, moderator),
      await close(player, id)
    ]) {
      expect(response.status).toBe(403);
    }
    const stored = await Ticket.findById(id).lean();
    expect(stored!.messages).toHaveLength(1);
    expect(stored!.status).toBe("open");
  });

  it("refuses a staff member whose Tickets:Manage is denied, even with Reply", async () => {
    const id = await openTicket();
    await UserPermission.create({ userId: supervisor, permissionKey: "Tickets:Manage", effect: "deny" });
    expect((await get(supervisor)).status).toBe(403);
    expect((await reply(supervisor, id)).status).toBe(403);
  });

  it("needs the action permission too: Manage alone does not allow a reply", async () => {
    const id = await openTicket();
    await UserPermission.create({ userId: moderator, permissionKey: "Tickets:Reply", effect: "deny" });
    expect((await reply(moderator, id)).status).toBe(403);
    expect((await get(moderator, `${MANAGE}/${id}`)).body.ticket.can.reply).toBe(false);
  });
});

describe("roles", () => {
  it("gives Admin a read-only queue: list and read work, every write is 403, the can flags are all false", async () => {
    const id = await openTicket();
    const list = await get(admin);
    expect(list.status).toBe(200);
    expect(list.body.can).toEqual(NO_RIGHTS);
    expect(list.body.tickets.map((ticket: { id: string }) => ticket.id)).toEqual([id]);
    const read = await get(admin, `${MANAGE}/${id}`);
    expect(read.status).toBe(200);
    expect(read.body.ticket.can).toEqual(NO_RIGHTS);
    for (const response of [await reply(admin, id), await setStatus(admin, id, "answered"), await assign(admin, id, supervisor), await close(admin, id)]) {
      expect(response.status).toBe(403);
    }
    expect(await AuditLog.countDocuments({ targetType: "Ticket" })).toBe(0);
  });

  it("lets a Moderator reply, change the status and close, but not assign", async () => {
    const id = await openTicket();
    expect((await get(moderator)).body.can).toEqual({ reply: true, changeStatus: true, assign: false, close: true });
    expect((await reply(moderator, id)).status).toBe(201);
    expect((await setStatus(moderator, id, "open")).status).toBe(200);
    expect((await assign(moderator, id, moderator)).status).toBe(403);
    expect((await close(moderator, id)).status).toBe(200);
  });

  it("lets a Supervisor and the Owner do everything", async () => {
    expect((await get(supervisor)).body.can).toEqual({ reply: true, changeStatus: true, assign: true, close: true });
    expect((await get(owner)).body.can).toEqual({ reply: true, changeStatus: true, assign: true, close: true });
  });
});

describe("assigning", () => {
  it("assigns only to an active account with Manage and Reply, and records it with names only", async () => {
    const id = await openTicket();
    const banned = await createUser("Moderator", "banned");
    const bad = "Assign the ticket to an active staff member with Tickets:Manage and Tickets:Reply who is not its author.";
    for (const target of [admin /* Manage without Reply */, player /* Reply without Manage */, banned, new mongoose.Types.ObjectId().toString()]) {
      const response = await assign(supervisor, id, target);
      expect(response.status).toBe(400);
      expect(response.body.message).toBe(bad);
    }
    expect((await assign(supervisor, id, "not-an-id")).status).toBe(400);
    expect((await assign(supervisor, id, moderator)).status).toBe(200);
    expect((await assign(supervisor, id, moderator)).status).toBe(409);
    expect((await get(supervisor, `${MANAGE}?assigned=unassigned`)).body.tickets).toEqual([]);
    expect((await get(moderator, `${MANAGE}?assigned=me`)).body.tickets.map((ticket: { id: string }) => ticket.id)).toEqual([id]);
    expect((await assign(supervisor, id, null)).status).toBe(200);

    const moderatorName = (await User.findById(moderator).lean())!.displayName;
    const entries = await AuditLog.find({ actionType: "ticket.assigned" }).sort({ createdAt: 1 }).lean();
    expect(entries.map(entry => [entry.previousValues, entry.newValues])).toEqual([
      [{ assignee: "Unassigned" }, { assignee: moderatorName }],
      [{ assignee: moderatorName }, { assignee: "Unassigned" }]
    ]);
  });

  it("never assigns a ticket to its own author", async () => {
    const id = await openTicket(owner);
    expect((await assign(supervisor, id, owner)).status).toBe(400);
  });
});

describe("own tickets", () => {
  it("refuses every staff action on a ticket the staff member opened (403), while another staff member can act", async () => {
    const id = await openTicket(owner);
    const read = await get(owner, `${MANAGE}/${id}`);
    expect(read.status).toBe(200);
    expect(read.body.ticket.own).toBe(true);
    expect(read.body.ticket.can).toEqual(NO_RIGHTS);
    expect((await get(owner)).body.tickets[0].own).toBe(true);
    for (const response of [await reply(owner, id), await setStatus(owner, id, "answered"), await assign(owner, id, supervisor), await close(owner, id)]) {
      expect(response.status).toBe(403);
      expect(response.body.message).toBe("You cannot handle your own ticket as staff.");
    }
    expect((await Ticket.findById(id).lean())!.messages).toHaveLength(1);
    expect((await reply(supervisor, id)).status).toBe(201);
  });
});

describe("status, closing and reopening", () => {
  it("replies set answered; status changes, closes and reopens are audited; refusals are 400 or 409", async () => {
    const id = await openTicket();
    expect((await reply(supervisor, id)).status).toBe(201);
    expect((await Ticket.findById(id).lean())!.status).toBe("answered");
    expect((await setStatus(supervisor, id, "answered")).status).toBe(409);
    expect((await setStatus(supervisor, id, "closed")).status).toBe(400);
    expect((await setStatus(supervisor, id, "open")).status).toBe(200);
    expect((await close(supervisor, id)).status).toBe(200);
    expect((await close(supervisor, id)).status).toBe(409);
    expect((await reply(supervisor, id)).status).toBe(409);
    expect((await assign(supervisor, id, moderator)).status).toBe(409);
    expect((await setStatus(supervisor, id, "open")).status).toBe(200);
    const reopened = await Ticket.findById(id).lean();
    expect(reopened!.status).toBe("open");
    expect(reopened!.closedAt).toBeUndefined();

    const entries = await AuditLog.find({ targetType: "Ticket" }).sort({ createdAt: 1, _id: 1 }).lean();
    expect(entries.map(entry => [entry.actionType, entry.previousValues, entry.newValues, entry.targetId, entry.actorId?.toString()])).toEqual([
      ["ticket.status_changed", { status: "answered" }, { status: "open" }, id, supervisor],
      ["ticket.closed", { status: "open" }, { status: "closed" }, id, supervisor],
      ["ticket.reopened", { status: "closed" }, { status: "open" }, id, supervisor]
    ]);
  });

  it("answers 404 for an unknown ticket and 400 for a bad id", async () => {
    const unknown = new mongoose.Types.ObjectId().toString();
    expect((await get(supervisor, `${MANAGE}/${unknown}`)).status).toBe(404);
    expect((await reply(supervisor, unknown)).status).toBe(404);
    expect((await close(supervisor, unknown)).status).toBe(404);
    expect((await get(supervisor, `${MANAGE}/bad`)).status).toBe(400);
  });
});

describe("privacy", () => {
  it("never puts the subject or any message text in the audit log", async () => {
    const id = await openTicket();
    await reply(supervisor, id, "SECRET-STAFF-REPLY");
    await send("post", player, `/api/tickets/mine/${id}/replies`, { message: "SECRET-PLAYER-REPLY" });
    await setStatus(supervisor, id, "answered");
    await assign(supervisor, id, moderator);
    await close(supervisor, id);
    await setStatus(supervisor, id, "open");
    const entries = await AuditLog.find({}).lean();
    expect(entries.map(entry => entry.actionType).sort()).toEqual(["ticket.assigned", "ticket.closed", "ticket.reopened", "ticket.status_changed"]);
    const dump = JSON.stringify(entries);
    for (const secret of ["SECRET-SUBJECT", "SECRET-BODY", "SECRET-STAFF-REPLY", "SECRET-PLAYER-REPLY", "lost car"]) {
      expect(dump).not.toContain(secret);
    }
  });

  it("never sends message text in the staff list", async () => {
    await openTicket();
    const list = await get(supervisor);
    expect(list.text).not.toContain("SECRET-BODY");
    expect(list.body.tickets[0].messages).toBeUndefined();
    expect(list.body.tickets[0]).toMatchObject({ subject: SUBJECT, status: "open", messageCount: 1, own: false, assignee: null });
    expect(list.body.tickets[0].player.id).toBe(player);
  });

  it("shows staff who wrote each message, but the player only sees 'fromStaff', never a staff name or id", async () => {
    const id = await openTicket();
    await reply(supervisor, id, "Staff answer");
    await assign(supervisor, id, moderator);
    const staffView = await get(moderator, `${MANAGE}/${id}`);
    const supervisorName = (await User.findById(supervisor).lean())!.displayName;
    const moderatorName = (await User.findById(moderator).lean())!.displayName;
    expect(staffView.body.ticket.messages[1]).toMatchObject({ fromStaff: true, authorName: supervisorName, body: "Staff answer" });
    expect(staffView.body.ticket.assignee.displayName).toBe(moderatorName);

    const playerView = await api().get(`/api/tickets/mine/${id}`).set("Cookie", loginCookie(player));
    expect(playerView.body.ticket.messages[1]).toEqual(expect.objectContaining({ fromStaff: true, body: "Staff answer" }));
    for (const hidden of [supervisorName, moderatorName, supervisor, moderator, "authorName", "assignee"]) {
      expect(playerView.text).not.toContain(hidden);
    }
  });
});

describe("list filters and pages", () => {
  it("filters by status and category, pages 25 at a time, and refuses unknown filters", async () => {
    const now = Date.now();
    await Ticket.collection.insertMany(Array.from({ length: 26 }, (_, index) => ({
      userId: new mongoose.Types.ObjectId(player), subject: `Ticket ${index}`, category: index === 0 ? "technical" : "general",
      status: index < 2 ? "answered" : "closed",
      messages: [{ _id: new mongoose.Types.ObjectId(), authorId: new mongoose.Types.ObjectId(player), fromStaff: false, body: BODY, createdAt: new Date(now) }],
      lastMessageAt: new Date(now), createdAt: new Date(now), updatedAt: new Date(now - index * 60_000)
    })));
    const first = await get(supervisor);
    expect(first.body.tickets).toHaveLength(25);
    expect(first.body.hasMore).toBe(true);
    expect((await get(supervisor, `${MANAGE}?page=2`)).body.tickets.map((ticket: { subject: string }) => ticket.subject)).toEqual(["Ticket 25"]);
    expect((await get(supervisor, `${MANAGE}?status=answered`)).body.tickets.map((ticket: { subject: string }) => ticket.subject)).toEqual(["Ticket 0", "Ticket 1"]);
    expect((await get(supervisor, `${MANAGE}?category=technical`)).body.tickets).toHaveLength(1);
    for (const query of ["?status=pending", "?category=ban_appeal", "?assigned=someone", "?page=0", "?userId=x"]) {
      expect((await get(supervisor, `${MANAGE}${query}`)).status, query).toBe(400);
    }
  });
});
