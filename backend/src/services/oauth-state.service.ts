import { createHash, randomBytes } from "node:crypto";
import { OAuthState } from "../models/OAuthState.js";

const STATE_TTL_MS = 10 * 60 * 1000;

const hashState = (state: string): string => {
  return createHash("sha256")
    .update(state)
    .digest("hex");
};

export const createOAuthState = async (): Promise<string> => {
  const state = randomBytes(32).toString("base64url");

  await OAuthState.create({
    stateHash: hashState(state),
    expiresAt: new Date(Date.now() + STATE_TTL_MS)
  });

  return state;
};

export const consumeOAuthState = async (
  state: string
): Promise<boolean> => {
  if (
    typeof state !== "string" ||
    !/^[A-Za-z0-9_-]{43}$/.test(state)
  ) {
    return false;
  }

  const result = await OAuthState.findOneAndDelete({
    stateHash: hashState(state),
    expiresAt: { $gt: new Date() }
  });

  return result !== null;
};