import { beforeEach, describe, expect, it } from "vitest";

import { UserPermission } from "../src/models/UserPermission.js";
import { api, createUser, loginCookie } from "./helpers.js";

// GET /shop/manage, /news/manage and /announcements/manage say what the user may do, from the real permissions.
const LISTS = [
  { url: "/api/shop/manage", module: "Shop", listKey: "products", flags: ["create", "edit", "delete"] },
  { url: "/api/news/manage", module: "News", listKey: "articles", flags: ["create", "edit", "delete", "publish"] },
  { url: "/api/announcements/manage", module: "Announcements", listKey: "announcements", flags: ["create", "edit", "delete", "publish"] }
] as const;

const flagsOf = (flags: readonly string[], value: boolean) => Object.fromEntries(flags.map(flag => [flag, value]));
const get = (url: string, userId: string) => api().get(url).set("Cookie", loginCookie(userId));

let owner: string;
let supervisor: string;
let admin: string;

beforeEach(async () => {
  owner = await createUser("Owner");
  supervisor = await createUser("Supervisor");
  admin = await createUser("Admin");
});

describe.each(LISTS)("$url", ({ url, module, listKey, flags }) => {
  it("gives the Owner every flag, with the list and no caching", async () => {
    const response = await get(url, owner);
    expect(response.status).toBe(200);
    expect(response.headers["cache-control"]).toBe("no-store");
    expect(Array.isArray(response.body[listKey])).toBe(true);
    expect(response.body.can).toEqual(flagsOf(flags, true));
  });

  it("follows the default role permissions for a Supervisor and an Admin", async () => {
    // default-permissions.ts: a Supervisor manages news and announcements but only views the shop; an Admin only views.
    expect((await get(url, supervisor)).body.can).toEqual(flagsOf(flags, module !== "Shop"));
    expect((await get(url, admin)).body.can).toEqual(flagsOf(flags, false));
  });

  it("follows a per-user override: a deny removes one flag, an allow adds one", async () => {
    const owned = module === "Shop" ? admin : supervisor;
    const effect = module === "Shop" ? "allow" : "deny";
    await UserPermission.create({ userId: owned, permissionKey: `${module}:Delete`, effect });
    const can = (await get(url, owned)).body.can;
    expect(can.delete).toBe(effect === "allow");
    for (const flag of flags.filter(item => item !== "delete")) expect(can[flag], flag).toBe(module === "Shop" ? false : true);
  });

  it("answers 401 without login and 403 without the View permission", async () => {
    expect((await api().get(url)).status).toBe(401);
    const citizen = await createUser("Citizen");
    const response = await get(url, citizen);
    expect(response.status).toBe(403);
    expect(response.body.can).toBeUndefined();
  });
});
