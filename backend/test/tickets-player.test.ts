import mongoose from "mongoose";
import { beforeEach, describe, expect, it } from "vitest";

import { Ticket } from "../src/models/Ticket.js";
import { UserPermission } from "../src/models/UserPermission.js";
import { ORIGIN, api, createUser, loginCookie } from "./helpers.js";

// Player side of the support tickets (/api/tickets/mine): own tickets only.
// Citizens have Tickets:View, Create, Reply and Close by default; Admin, Supervisor and Moderator have none.
const MINE = "/api/tickets/mine";
const message = "My car disappeared after the last server restart.";
const valid = { subject: "Lost vehicle", category: "bug", message };

let player: string;
let other: string;

beforeEach(async () => {
  player = await createUser("Citizen");
  other = await createUser("Whitelisted Citizen");
});

const get = (userId: string, path = MINE) => api().get(path).set("Cookie", loginCookie(userId));
const post = (userId: string, path: string, body: unknown = {}) =>
  api().post(path).set("Origin", ORIGIN).set("Cookie", loginCookie(userId)).send(body as object);
const create = async (userId: string, body: object = valid) => {
  const response = await post(userId, MINE, body);
  expect(response.status, JSON.stringify(response.body)).toBe(201);
  return response.body.id as string;
};

describe("access", () => {
  it("answers 401 without a login cookie on every route", async () => {
    const id = new mongoose.Types.ObjectId().toString();
    expect((await api().get(MINE)).status).toBe(401);
    expect((await api().get(`${MINE}/${id}`)).status).toBe(401);
    for (const path of [MINE, `${MINE}/${id}/replies`, `${MINE}/${id}/close`]) {
      expect((await api().post(path).set("Origin", ORIGIN).send({})).status).toBe(401);
    }
  });

  it("refuses writes from another site (Origin check) before anything else", async () => {
    const response = await api().post(MINE).set("Origin", "https://evil.example").set("Cookie", loginCookie(player)).send(valid);
    expect(response.status).toBe(403);
    expect(await Ticket.countDocuments()).toBe(0);
  });

  it("staff roles cannot open tickets in v1 (no Tickets:Create): 403; their own list is empty", async () => {
    await create(player);
    for (const role of ["Admin", "Supervisor", "Moderator"] as const) {
      const staff = await createUser(role);
      expect((await post(staff, MINE, valid)).status).toBe(403);
      // Tickets:View only reaches your own tickets: the player's ticket is not in a staff member's list.
      const list = await get(staff);
      expect(list.status).toBe(200);
      expect(list.body.tickets).toEqual([]);
    }
    expect(await Ticket.countDocuments()).toBe(1);
  });

  it("answers 403 for each action whose permission is denied to the player", async () => {
    const id = await create(player);
    await UserPermission.create([
      { userId: player, permissionKey: "Tickets:Create", effect: "deny" },
      { userId: player, permissionKey: "Tickets:Reply", effect: "deny" },
      { userId: player, permissionKey: "Tickets:Close", effect: "deny" }
    ]);
    expect((await post(player, MINE, valid)).status).toBe(403);
    expect((await post(player, `${MINE}/${id}/replies`, { message: "Hello" })).status).toBe(403);
    expect((await post(player, `${MINE}/${id}/close`)).status).toBe(403);
    expect((await get(player, `${MINE}/${id}`)).status).toBe(200); // View is still allowed
    await UserPermission.create({ userId: player, permissionKey: "Tickets:View", effect: "deny" });
    expect((await get(player)).status).toBe(403);
  });

  it("answers 403 'Your account is not active.' for a banned account", async () => {
    const banned = await createUser("Citizen", "banned");
    const response = await post(banned, MINE, valid);
    expect(response.status).toBe(403);
    expect(response.body.message).toBe("Your account is not active.");
  });
});

describe("create, list and read", () => {
  it("creates a ticket, lists it without its messages, and reads it with the first message", async () => {
    const id = await create(player, { ...valid, subject: "  Lost vehicle  " });
    const list = await get(player);
    expect(list.status).toBe(200);
    expect(list.headers["cache-control"]).toBe("no-store");
    expect(list.body).toMatchObject({ success: true, page: 1, hasMore: false });
    expect(list.body.tickets).toHaveLength(1);
    const summary = list.body.tickets[0];
    expect(summary).toMatchObject({ id, subject: "Lost vehicle", category: "bug", status: "open", messageCount: 1, closedAt: null });
    expect(summary.reference).toBe(`#${id.slice(-6).toUpperCase()}`);
    expect(summary.messages).toBeUndefined();
    expect(list.text).not.toContain(message);

    const read = await get(player, `${MINE}/${id}`);
    expect(read.status).toBe(200);
    expect(read.body.ticket.messages).toHaveLength(1);
    expect(read.body.ticket.messages[0]).toMatchObject({ fromStaff: false, body: message });
    expect(Object.keys(read.body.ticket.messages[0]).sort()).toEqual(["body", "createdAt", "fromStaff", "id"]);
    for (const key of ["userId", "authorId", "assignedTo", "closedBy"]) expect(read.text).not.toContain(`"${key}"`);
  });

  it("never shows a staff member's name or id to the player: staff messages are only marked fromStaff", async () => {
    const id = await create(player);
    const staff = await createUser("Supervisor");
    await Ticket.updateOne({ _id: id }, {
      $push: { messages: { authorId: new mongoose.Types.ObjectId(staff), fromStaff: true, body: "We are looking into it.", createdAt: new Date() } },
      $set: { status: "answered", assignedTo: new mongoose.Types.ObjectId(staff) }
    });
    const read = await get(player, `${MINE}/${id}`);
    expect(read.body.ticket.status).toBe("answered");
    expect(read.body.ticket.messages[1]).toMatchObject({ fromStaff: true, body: "We are looking into it." });
    expect(read.text).not.toContain(staff);
    expect(read.text).not.toContain("Supervisor");
  });

  it("does not use the #reference to find a ticket", async () => {
    const id = await create(player);
    const reference = `#${id.slice(-6).toUpperCase()}`;
    expect((await get(player, `${MINE}/${encodeURIComponent(reference)}`)).status).toBe(400);
    expect((await get(player, `${MINE}/${id.slice(-6)}`)).status).toBe(400);
  });

  it("pages the list 20 at a time, newest activity first", async () => {
    const now = Date.now();
    await Ticket.collection.insertMany(Array.from({ length: 21 }, (_, index) => ({
      userId: new mongoose.Types.ObjectId(player), subject: `Ticket ${index}`, category: "general", status: "closed",
      messages: [{ _id: new mongoose.Types.ObjectId(), authorId: new mongoose.Types.ObjectId(player), fromStaff: false, body: message, createdAt: new Date(now) }],
      lastMessageAt: new Date(now), createdAt: new Date(now), updatedAt: new Date(now - index * 60_000)
    })));
    const first = await get(player, `${MINE}?page=1`);
    expect(first.body.tickets).toHaveLength(20);
    expect(first.body.tickets[0].subject).toBe("Ticket 0");
    expect(first.body.hasMore).toBe(true);
    const second = await get(player, `${MINE}?page=2`);
    expect(second.body.tickets.map((ticket: { subject: string }) => ticket.subject)).toEqual(["Ticket 20"]);
    expect(second.body.hasMore).toBe(false);
  });
});

describe("own tickets only", () => {
  it("never lists another player's tickets", async () => {
    await create(other, { ...valid, subject: "Their ticket" });
    const mine = await create(player);
    const list = await get(player);
    expect(list.body.tickets.map((ticket: { id: string }) => ticket.id)).toEqual([mine]);
    expect(list.text).not.toContain("Their ticket");
  });

  it("answers 404 'Ticket not found.' to read, reply to or close another player's ticket, and changes nothing", async () => {
    const theirs = await create(other, { ...valid, subject: "Their ticket" });
    const read = await get(player, `${MINE}/${theirs}`);
    expect(read.status).toBe(404);
    expect(read.body.message).toBe("Ticket not found.");
    expect(read.text).not.toContain("Their ticket");
    expect((await post(player, `${MINE}/${theirs}/replies`, { message: "Injected reply" })).status).toBe(404);
    expect((await post(player, `${MINE}/${theirs}/close`)).status).toBe(404);
    const stored = await Ticket.findById(theirs).lean();
    expect(stored!.messages).toHaveLength(1);
    expect(stored!.status).toBe("open");
  });

  it("answers 404 for an unknown ticket id and 400 for an id that is not an ObjectId", async () => {
    const unknown = new mongoose.Types.ObjectId().toString();
    expect((await get(player, `${MINE}/${unknown}`)).status).toBe(404);
    const bad = await get(player, `${MINE}/not-an-id`);
    expect(bad.status).toBe(400);
    expect(bad.body.message).toBe("Invalid ticket id.");
  });

  it("ignores any owner sent in the body: the owner always comes from the login cookie", async () => {
    const response = await post(player, MINE, { ...valid, userId: other });
    expect(response.status).toBe(400); // unknown field
    expect(await Ticket.countDocuments()).toBe(0);
  });
});

describe("replies and closing", () => {
  it("adds a reply, sets the ticket back to open, and trims the text", async () => {
    const id = await create(player);
    await Ticket.updateOne({ _id: id }, { $set: { status: "answered" } });
    const response = await post(player, `${MINE}/${id}/replies`, { message: "  Still missing.  " });
    expect(response.status).toBe(201);
    const ticket = (await get(player, `${MINE}/${id}`)).body.ticket;
    expect(ticket.status).toBe("open");
    expect(ticket.messages.map((item: { body: string }) => item.body)).toEqual([message, "Still missing."]);
  });

  it("closes an own ticket; a closed ticket takes no reply and cannot be closed again (409)", async () => {
    const id = await create(player);
    const closed = await post(player, `${MINE}/${id}/close`);
    expect(closed.status).toBe(200);
    const ticket = (await get(player, `${MINE}/${id}`)).body.ticket;
    expect(ticket.status).toBe("closed");
    expect(typeof ticket.closedAt).toBe("string");
    const reply = await post(player, `${MINE}/${id}/replies`, { message: "Hello again" });
    expect(reply.status).toBe(409);
    expect(reply.body.message).toBe("This ticket is closed.");
    const again = await post(player, `${MINE}/${id}/close`);
    expect(again.status).toBe(409);
    expect(again.body.message).toBe("This ticket is closed.");
  });
});

describe("caps (409)", () => {
  it("allows at most 3 open tickets per player; closing one frees a place; other players are not affected", async () => {
    const first = await create(player);
    await create(player);
    await create(player);
    const fourth = await post(player, MINE, valid);
    expect(fourth.status).toBe(409);
    expect(fourth.body.message).toBe("You can have at most 3 open tickets. Close one before opening another.");
    expect(await Ticket.countDocuments({ userId: player })).toBe(3);
    await create(other); // another player still can
    expect((await post(player, `${MINE}/${first}/close`)).status).toBe(200);
    await create(player);
  });

  it("refuses the 101st message of a ticket", async () => {
    const id = await create(player);
    const filler = Array.from({ length: 98 }, () => ({
      _id: new mongoose.Types.ObjectId(), authorId: new mongoose.Types.ObjectId(player), fromStaff: false, body: "More", createdAt: new Date()
    }));
    await Ticket.updateOne({ _id: id }, { $push: { messages: { $each: filler } } });
    expect((await post(player, `${MINE}/${id}/replies`, { message: "Message 100" })).status).toBe(201);
    const full = await post(player, `${MINE}/${id}/replies`, { message: "Message 101" });
    expect(full.status).toBe(409);
    expect(full.body.message).toBe("This ticket has reached the limit of 100 messages. Open a new ticket.");
    expect((await Ticket.findById(id).lean())!.messages).toHaveLength(100);
  });
});

describe("validation (400)", () => {
  const MESSAGE = "Subject (3-120), a valid category and a message (20-2000) are required.";
  it.each([
    ["no body", {}],
    ["a short subject", { ...valid, subject: "ab" }],
    ["a long subject", { ...valid, subject: "x".repeat(121) }],
    ["a subject of spaces", { ...valid, subject: "     " }],
    ["an unknown category", { ...valid, category: "ban_appeal" }],
    ["a short first message", { ...valid, message: "Too short" }],
    ["a long first message", { ...valid, message: "x".repeat(2001) }],
    ["a message that is not text", { ...valid, message: { $gt: "" } }],
    ["an unknown field", { ...valid, priority: "Urgent" }],
    ["a status field", { ...valid, status: "closed" }]
  ])("refuses a ticket with %s", async (_label, body) => {
    const response = await post(player, MINE, body);
    expect(response.status).toBe(400);
    expect(response.body.message).toBe(MESSAGE);
    expect(await Ticket.countDocuments()).toBe(0);
  });

  it("accepts the exact limits", async () => {
    await create(player, { subject: "abc", category: "other", message: "x".repeat(20) });
    await create(player, { subject: "x".repeat(120), category: "player_report", message: "x".repeat(2000) });
  });

  it("refuses an empty, too long, non-text or extended reply", async () => {
    const id = await create(player);
    for (const body of [{}, { message: "   " }, { message: "x".repeat(2001) }, { message: 42 }, { message: "Hi", fromStaff: true }]) {
      const response = await post(player, `${MINE}/${id}/replies`, body);
      expect(response.status, JSON.stringify(body)).toBe(400);
      expect(response.body.message).toBe("A message of 1-2000 characters is required.");
    }
    expect((await Ticket.findById(id).lean())!.messages).toHaveLength(1);
  });

  it("refuses fields when closing, and a bad page number", async () => {
    const id = await create(player);
    expect((await post(player, `${MINE}/${id}/close`, { status: "open" })).status).toBe(400);
    for (const query of ["?page=0", "?page=abc", "?page=101", "?userId=x"]) {
      expect((await get(player, `${MINE}${query}`)).status, query).toBe(400);
    }
  });
});

describe("rate limits per player (429)", () => {
  it("allows 5 new tickets per hour per player, counting refused ones; another player keeps their own count", async () => {
    for (let attempt = 1; attempt <= 5; attempt++) {
      const response = await post(player, MINE, valid);
      expect(response.status, `attempt ${attempt}`).toBe(attempt <= 3 ? 201 : 409);
    }
    const blocked = await post(player, MINE, valid);
    expect(blocked.status).toBe(429);
    expect(blocked.body.message).toBe("Too many requests. Please try again later.");
    // Same IP address, different player: not blocked.
    expect((await post(other, MINE, valid)).status).toBe(201);
  });

  it("allows 30 replies per 15 minutes per player; another player keeps their own count", async () => {
    const mine = await create(player);
    const theirs = await create(other);
    for (let attempt = 1; attempt <= 30; attempt++) {
      expect((await post(player, `${MINE}/${mine}/replies`, { message: `Reply ${attempt}` })).status, `attempt ${attempt}`).toBe(201);
    }
    const blocked = await post(player, `${MINE}/${mine}/replies`, { message: "Reply 31" });
    expect(blocked.status).toBe(429);
    expect((await Ticket.findById(mine).lean())!.messages).toHaveLength(31);
    expect((await post(other, `${MINE}/${theirs}/replies`, { message: "My reply" })).status).toBe(201);
    // Reading is not limited.
    expect((await get(player, `${MINE}/${mine}`)).status).toBe(200);
  });
});
