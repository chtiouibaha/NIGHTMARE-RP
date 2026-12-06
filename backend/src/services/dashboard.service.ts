import { User } from "../models/User.js";
import { WhitelistApplication } from "../models/WhitelistApplication.js";

export interface DashboardStats {
  players: number;
  whitelisted: number;
  pendingApplications: number;
  suspendedAccounts: number;
}

// Real counts, computed in parallel by the database.
export const getDashboardStats = async (): Promise<DashboardStats> => {
  const [players, whitelisted, pendingApplications, suspendedAccounts] =
    await Promise.all([
      User.countDocuments({}),
      User.countDocuments({ whitelistStatus: "approved" }),
      WhitelistApplication.countDocuments({ status: "pending" }),
      User.countDocuments({ accountStatus: { $in: ["suspended", "banned"] } })
    ]);

  return { players, whitelisted, pendingApplications, suspendedAccounts };
};
