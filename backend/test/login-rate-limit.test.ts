import { describe, expect, it } from "vitest";

import { api } from "./helpers.js";

// Its own file: the limiters count in memory for as long as the app module lives,
// and Vitest gives every test file a fresh copy of the modules.
const SITE = "http://localhost:4200";

describe("Discord login rate limits (30 requests per 15 minutes)", () => {
  it("sends the 31st login start to /login?auth=too_many_attempts instead of JSON", async () => {
    for (let attempt = 1; attempt <= 30; attempt++) {
      const response = await api().get("/api/auth/discord");
      expect(response.headers.location, `attempt ${attempt}`).toMatch(/^https:\/\/discord\.com\/oauth2\/authorize/);
    }
    const blocked = await api().get("/api/auth/discord");
    expect(blocked.status).toBe(302);
    expect(blocked.headers.location).toBe(`${SITE}/login?auth=too_many_attempts`);
  });

  it("does the same for the 31st callback", async () => {
    for (let attempt = 1; attempt <= 30; attempt++) {
      const response = await api().get("/api/auth/discord/callback?code=c&state=x&iss=https://discord.com");
      expect(response.headers.location, `attempt ${attempt}`).toBe(`${SITE}/login?auth=invalid_state`);
    }
    const blocked = await api().get("/api/auth/discord/callback?code=c&state=x&iss=https://discord.com");
    expect(blocked.status).toBe(302);
    expect(blocked.headers.location).toBe(`${SITE}/login?auth=too_many_attempts`);
  });
});
