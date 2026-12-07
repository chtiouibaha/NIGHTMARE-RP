import express from "express";
import mongoose from "mongoose";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { PERMISSION_ACTIONS, PERMISSION_MODULES, type PermissionModule } from "../src/constants/permissions.js";
import { requirePermission } from "../src/middleware/permission.middleware.js";
import { Role } from "../src/models/Role.js";
import { UserPermission } from "../src/models/UserPermission.js";
import { hasPermission, loadPermissionCheck } from "../src/services/permission.service.js";
import { createUser } from "./helpers.js";

// Every key of the catalog ("Module:Action"), plus keys the catalog does not have.
const CATALOG = PERMISSION_MODULES.flatMap(module => PERMISSION_ACTIONS[module].map(action => `${module}:${action}`));
const ODD_KEYS = ["news:create", " News:Create ", "Nope:Nothing", ""];

let users: Record<string, string>;

beforeEach(async () => {
  users = {
    owner: await createUser("Owner"),
    bannedOwner: await createUser("Owner", "banned"),
    supervisor: await createUser("Supervisor"),
    suspendedSupervisor: await createUser("Supervisor", "suspended"),
    admin: await createUser("Admin"),
    moderator: await createUser("Moderator"),
    citizen: await createUser("Citizen"),
    unknown: new mongoose.Types.ObjectId().toString(),
    invalid: "not-an-id"
  };
  // Overrides. Keys are saved trimmed and lowercase by the model, whatever the input.
  await UserPermission.create([
    { userId: users.supervisor, permissionKey: "News:Delete", effect: "deny" },
    { userId: users.admin, permissionKey: "Shop:Create", effect: "allow" },
    { userId: users.admin, permissionKey: "  BANS:CREATE  ", effect: "allow" },
    { userId: users.moderator, permissionKey: "Bans:View", effect: "deny" }
  ]);
  // A role list is compared exactly: a lowercase entry does not give "News:Create".
  await Role.updateOne({ name: "Moderator" }, { $push: { permissions: "news:create" } });
});

describe("hasPermission and loadPermissionCheck", () => {
  it("agree on every user and every key (52 catalog keys plus odd forms)", async () => {
    expect(CATALOG).toHaveLength(52);
    for (const [name, id] of Object.entries(users)) {
      const may = await loadPermissionCheck(id);
      for (const key of [...CATALOG, ...ODD_KEYS]) {
        expect(may(key), `${name} ${key}`).toBe(await hasPermission(id, key));
      }
    }
  });

  const cases: [user: string, key: string, expected: boolean, why: string][] = [
    ["owner", "Roles & Permissions:Manage", true, "the Owner has every permission"],
    ["owner", "Nope:Nothing", true, "the Owner rule answers yes even outside the catalog"],
    ["bannedOwner", "Dashboard:View", false, "an inactive account has nothing, Owner or not"],
    ["suspendedSupervisor", "News:Create", false, "an inactive account has nothing"],
    ["supervisor", "News:Create", true, "from the role"],
    ["supervisor", "News:Delete", false, "a deny override beats the role"],
    ["supervisor", "news:delete", false, "an override is found in lowercase"],
    ["admin", "Shop:Create", true, "an allow override adds what the role lacks"],
    ["admin", "Bans:Create", true, "an override saved with spaces and capitals still matches"],
    ["admin", "Shop:Edit", false, "not in the role and no override"],
    ["moderator", "Bans:View", false, "a deny override removes a role permission"],
    ["moderator", "News:Create", false, "the role holds news:create in lowercase: role keys match exactly"],
    ["moderator", "news:create", true, "the exact lowercase role entry matches itself"],
    ["citizen", "Dashboard:View", false, "a citizen is not staff"],
    ["unknown", "Dashboard:View", false, "no such user"],
    ["invalid", "Dashboard:View", false, "not a valid id"]
  ];

  for (const [user, key, expected, why] of cases) {
    it(`${user} / "${key}" is ${expected}: ${why}`, async () => {
      expect(await hasPermission(users[user], key)).toBe(expected);
      expect((await loadPermissionCheck(users[user]))(key)).toBe(expected);
    });
  }

  it("loads the user, the role and the overrides once, whatever the number of keys", async () => {
    mongoose.set("debug", false);
    let queries = 0;
    mongoose.set("debug", () => { queries += 1; });
    const may = await loadPermissionCheck(users.supervisor);
    for (const key of CATALOG) may(key);
    mongoose.set("debug", false);
    expect(queries).toBe(3);
  });
});

describe("requirePermission", () => {
  // A small app: the real middleware behind a stand-in for authenticate (x-user-id header).
  const appFor = (module: PermissionModule, action: string) => {
    const app = express();
    app.use((req, _res, next) => {
      const id = req.header("x-user-id");
      if (id) req.user = { id };
      next();
    });
    app.get("/", requirePermission(module, action as never), (_req, res) => { res.status(200).json({ ok: true }); });
    return app;
  };

  it("answers 401 without a user", async () => {
    const response = await request(appFor("News", "View")).get("/");
    expect(response.status).toBe(401);
    expect(response.body).toEqual({ success: false, message: "Authentication required" });
  });

  it("lets through exactly the users hasPermission allows, and answers 403 to the others", async () => {
    for (const module of PERMISSION_MODULES) {
      for (const action of PERMISSION_ACTIONS[module]) {
        const app = appFor(module, action);
        for (const [name, id] of Object.entries(users)) {
          const allowed = await hasPermission(id, `${module}:${action}`);
          const response = await request(app).get("/").set("x-user-id", id);
          expect(response.status, `${name} ${module}:${action}`).toBe(allowed ? 200 : 403);
          if (!allowed) expect(response.body.message).toBe("You do not have permission to perform this action");
        }
      }
    }
  });
});
