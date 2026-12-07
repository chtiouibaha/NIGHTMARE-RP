import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { User } from "../src/models/User.js";
import { api } from "./helpers.js";

// GET /api/auth/discord then /api/auth/discord/callback. Discord itself is replaced by a stub of fetch:
// no request leaves the machine.
const SITE = "http://localhost:4200";
const CALLBACK = "/api/auth/discord/callback";

// Starts a login like the browser does and returns the state and the state cookie.
const startLogin = async () => {
  const response = await api().get("/api/auth/discord");
  expect(response.status).toBe(302);
  const state = new URL(response.headers.location).searchParams.get("state")!;
  const cookie = (response.headers["set-cookie"] as unknown as string[]).find(value => value.startsWith("nightmare_oauth_state="))!;
  return { state, cookie: cookie.split(";")[0] };
};
const callback = (query: string, cookie?: string) => {
  const call = api().get(`${CALLBACK}?${query}`);
  if (cookie) call.set("Cookie", cookie);
  return call;
};
const cookiesOf = (response: { headers: Record<string, unknown> }) => (response.headers["set-cookie"] as string[] | undefined) ?? [];
const accessCookie = (response: { headers: Record<string, unknown> }) => cookiesOf(response).find(value => value.startsWith("nightmare_access_token="));

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
// Discord answers: the token exchange, then the user.
const discordAnswers = (user: object | null, tokenStatus = 200) => {
  const fetch = vi.fn(async (url: string | URL) => {
    if (String(url) === "https://discord.com/api/oauth2/token") return tokenStatus === 200 ? json({ access_token: "discord-token", token_type: "Bearer", expires_in: 600 }) : json({ error: "invalid_grant" }, tokenStatus);
    if (String(url) === "https://discord.com/api/v10/users/@me" && user) return json(user);
    throw new Error(`Unexpected request in a test: ${String(url)}`);
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
};

let errors: ReturnType<typeof vi.spyOn>;
beforeEach(() => { errors = vi.spyOn(console, "error").mockImplementation(() => undefined); });
afterEach(() => { errors.mockRestore(); });

describe("Discord login redirects", () => {
  it("success: goes to /?auth=success with the HttpOnly login cookie, and creates the account", async () => {
    const fetch = discordAnswers({ id: "discord-new", username: "newplayer", global_name: "New Player", avatar: null });
    const { state, cookie } = await startLogin();
    const response = await callback(`code=good-code&state=${state}&iss=https://discord.com`, cookie);
    expect(response.status).toBe(302);
    expect(response.headers.location).toBe(`${SITE}/?auth=success`);
    const login = accessCookie(response)!;
    expect(login).toMatch(/HttpOnly/);
    expect(login).toMatch(/Path=\/api/);
    expect(login).toMatch(/SameSite=Lax/);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(await User.findOne({ discordId: "discord-new" }).lean()).toMatchObject({ role: "Citizen", accountStatus: "active" });
    expect(errors).not.toHaveBeenCalled();
  });

  it("invalid_state: no state cookie, a different state, or a state used twice", async () => {
    discordAnswers({ id: "discord-x", username: "x" });
    const { state, cookie } = await startLogin();
    const noCookie = await callback(`code=c&state=${state}&iss=https://discord.com`);
    expect(noCookie.headers.location).toBe(`${SITE}/login?auth=invalid_state`);
    const other = await startLogin();
    const mismatch = await callback(`code=c&state=${state}&iss=https://discord.com`, other.cookie);
    expect(mismatch.headers.location).toBe(`${SITE}/login?auth=invalid_state`);
    const first = await callback(`code=c&state=${state}&iss=https://discord.com`, cookie);
    expect(first.headers.location).toBe(`${SITE}/?auth=success`);
    const replay = await callback(`code=c&state=${state}&iss=https://discord.com`, cookie);
    expect(replay.headers.location).toBe(`${SITE}/login?auth=invalid_state`);
    expect(accessCookie(replay)).toBeUndefined();
  });

  it("invalid_issuer: the answer does not come from discord.com", async () => {
    const fetch = discordAnswers(null);
    const { state, cookie } = await startLogin();
    const response = await callback(`code=c&state=${state}&iss=https://evil.example`, cookie);
    expect(response.headers.location).toBe(`${SITE}/login?auth=invalid_issuer`);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("discord_denied: the user clicked Cancel on Discord", async () => {
    const fetch = discordAnswers(null);
    const { state, cookie } = await startLogin();
    const response = await callback(`error=access_denied&state=${state}&iss=https://discord.com`, cookie);
    expect(response.headers.location).toBe(`${SITE}/login?auth=discord_denied`);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("discord_failed: a duplicated parameter", async () => {
    const { state, cookie } = await startLogin();
    const response = await callback(`code=c&state=${state}&state=${state}&iss=https://discord.com`, cookie);
    expect(response.headers.location).toBe(`${SITE}/login?auth=discord_failed`);
  });

  it("discord_failed: the code exchange fails; the log holds only the error name and message", async () => {
    discordAnswers(null, 400);
    const { state, cookie } = await startLogin();
    const response = await callback(`code=secret-code-123&state=${state}&iss=https://discord.com`, cookie);
    expect(response.headers.location).toBe(`${SITE}/login?auth=discord_failed`);
    expect(accessCookie(response)).toBeUndefined();
    expect(errors).toHaveBeenCalledTimes(1);
    expect(errors).toHaveBeenCalledWith("Discord login callback failed: Error: Discord token exchange failed.");
    const logged = JSON.stringify(errors.mock.calls);
    for (const secret of ["secret-code-123", state, "discord-token", "nightmare_oauth_state"]) expect(logged).not.toContain(secret);
  });

  it("account_inactive: a banned account gets no session", async () => {
    await User.create({ discordId: "discord-banned", username: "banned", displayName: "Banned", accountStatus: "banned" });
    discordAnswers({ id: "discord-banned", username: "banned", global_name: "Banned", avatar: null });
    const { state, cookie } = await startLogin();
    const response = await callback(`code=c&state=${state}&iss=https://discord.com`, cookie);
    expect(response.headers.location).toBe(`${SITE}/login?auth=account_inactive`);
    expect(accessCookie(response)).toBeUndefined();
  });

  it("every failure clears the state cookie and never sends JSON", async () => {
    const response = await callback("code=c&state=x&iss=https://discord.com");
    expect(response.status).toBe(302);
    expect(response.headers["content-type"] ?? "").not.toMatch(/json/);
    expect(cookiesOf(response).some(value => value.startsWith("nightmare_oauth_state=;"))).toBe(true);
  });
});
