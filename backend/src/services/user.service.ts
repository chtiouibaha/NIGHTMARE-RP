import { User } from "../models/User.js";

export const getPublicProfile = async (userId: string) => {
  const user = await User.findById(userId)
    .select("username displayName role accountStatus whitelistStatus")
    .lean();

  if (!user) {
    return null;
  }

  return {
    id: user._id.toString(),
    username: user.username,
    displayName: user.displayName,
    role: user.role,
    accountStatus: user.accountStatus,
    whitelistStatus: user.whitelistStatus
  };
};