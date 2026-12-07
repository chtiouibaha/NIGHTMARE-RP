import request from "supertest";
import type { UserRole, AccountStatus } from "../src/models/User.js";

import app from "../src/app.js";
import { User } from "../src/models/User.js";
import { createAccessToken } from "../src/services/token.service.js";

// The site address the Origin check trusts (FRONTEND_URL in test/setup.ts).
export const ORIGIN = "http://localhost:4200";

export const api = () => request(app);

let count = 0;

// Creates a user and returns its id.
export const createUser = async (role: UserRole, accountStatus: AccountStatus = "active"): Promise<string> => {
  count += 1;
  const user = await User.create({
    discordId: `test-discord-${count}`,
    username: `user${count}`,
    displayName: `${role} ${count}`,
    role,
    accountStatus
  });
  return user._id.toString();
};

// The login cookie, as the real login sets it.
export const loginCookie = (userId: string): string => `nightmare_access_token=${createAccessToken(userId)}`;
