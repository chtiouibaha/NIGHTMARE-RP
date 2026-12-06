import { User } from "../models/User.js";

export const listPlayers = async () => {
  const users = await User.find()
    .select("username displayName role accountStatus whitelistStatus createdAt")
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();

  return users.map(user => ({
    id: user._id.toString(),
    username: user.username,
    displayName: user.displayName,
    role: user.role,
    accountStatus: user.accountStatus,
    whitelistStatus: user.whitelistStatus,
    createdAt: user.createdAt
  }));
};