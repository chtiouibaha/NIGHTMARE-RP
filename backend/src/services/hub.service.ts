import { Ban } from "../models/Ban.js";
import { User } from "../models/User.js";
import { WhitelistApplication } from "../models/WhitelistApplication.js";

// GET /api/players/me/hub: the logged-in player's own hub data, never another player's.
// Short facts only. Never the application answers, review notes or reviewer,
// and never the ban reason, lift notes or the staff who created or lifted it.

export interface HubApplication {
  characterName: string;
  status: "pending" | "approved" | "rejected";
  createdAt: Date;
  reviewedAt: Date | null;
}

export interface HubBan {
  type: "temporary" | "permanent";
  status: "active" | "lifted" | "expired";
  startsAt: Date;
  expiresAt: Date | null;
  liftedAt: Date | null;
}

export interface PlayerHub {
  account: { createdAt: Date };
  latestApplication: HubApplication | null;
  latestBan: HubBan | null;
}

const NEWEST_FIRST = { createdAt: -1, _id: -1 } as const;

// Returns null when the account no longer exists.
export const getOwnHub = async (userId: string): Promise<PlayerHub | null> => {
  const [user, application, ban] = await Promise.all([
    User.findById(userId).select("createdAt").lean(),
    WhitelistApplication.findOne({ userId })
      .sort(NEWEST_FIRST)
      .select("characterName status createdAt reviewedAt")
      .lean(),
    Ban.findOne({ userId })
      .sort(NEWEST_FIRST)
      .select("type status startsAt expiresAt liftedAt")
      .lean()
  ]);

  if (!user) {
    return null;
  }

  // Each field is copied by name, so nothing else can leak into the answer.
  return {
    account: { createdAt: user.createdAt },
    latestApplication: application
      ? {
          characterName: application.characterName,
          status: application.status,
          createdAt: application.createdAt,
          reviewedAt: application.reviewedAt ?? null
        }
      : null,
    latestBan: ban
      ? {
          type: ban.type,
          status: ban.status,
          startsAt: ban.startsAt,
          expiresAt: ban.expiresAt ?? null,
          liftedAt: ban.liftedAt ?? null
        }
      : null
  };
};
