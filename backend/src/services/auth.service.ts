import { User } from "../models/User.js";
import type { DiscordUser } from "./discord-oauth.service.js";

export const findOrCreateDiscordUser = async (
  discordUser: DiscordUser
) => {
  if (!discordUser.id || !discordUser.username) {
    throw new Error("Invalid Discord user information.");
  }

  const displayName =
    discordUser.global_name?.trim() ||
    discordUser.username;

  const user = await User.findOneAndUpdate(
    {
      discordId: discordUser.id
    },
    {
      $set: {
        username: discordUser.username,
        displayName
      },
      $setOnInsert: {
        role: "Citizen",
        accountStatus: "active",
        whitelistStatus: "not_applied"
      }
    },
    {
      new: true,
      upsert: true,
      runValidators: true,
      setDefaultsOnInsert: true
    }
  );

  if (!user) {
    throw new Error("Unable to create or retrieve user account.");
  }

  return user;
};