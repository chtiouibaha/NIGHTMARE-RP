import mongoose from "mongoose";

import { User } from "../models/User.js";
import { WhitelistApplication } from "../models/WhitelistApplication.js";
import { recordAudit } from "./audit.service.js";

type PersonName = { username: string; displayName: string } | null;

export const listApplications = async () => {
  const applications = await WhitelistApplication.find()
    .sort({ createdAt: -1 })
    .limit(200)
    .populate<{ userId: PersonName }>("userId", "username displayName")
    .populate<{ reviewedBy?: PersonName }>("reviewedBy", "username displayName")
    .lean();

  return applications.map(application => ({
    id: application._id.toString(),
    username: application.userId?.username ?? null,
    displayName: application.userId?.displayName ?? null,
    characterName: application.characterName,
    age: application.age,
    experience: application.experience,
    scenario: application.scenario,
    status: application.status,
    reviewNotes: application.reviewNotes ?? "",
    reviewer: application.reviewedBy?.displayName ?? null,
    reviewedAt: application.reviewedAt ?? null,
    createdAt: application.createdAt
  }));
};

export type Decision = "approved" | "rejected";

// Returns false when there is no pending application with this ID.
export const reviewApplication = async (
  applicationId: string,
  decision: Decision,
  reviewerId: string,
  notes: string
): Promise<boolean> => {
  if (!mongoose.isValidObjectId(applicationId)) {
    return false;
  }

  let reviewed = false;

  // The role at the time of the action, for the journal.
  const reviewer = await User.findById(reviewerId).select("role").lean();

  // Both documents and the journal entry change together, or nothing does.
  await mongoose.connection.transaction(async session => {
    const application = await WhitelistApplication.findOneAndUpdate(
      { _id: applicationId, status: "pending" },
      {
        $set: {
          status: decision,
          reviewNotes: notes,
          reviewedBy: reviewerId,
          reviewedAt: new Date()
        }
      },
      { returnDocument: "after", session }
    );

    reviewed = application !== null;

    if (!application) {
      return;
    }

    // Read the player before the change, for the journal's "previous" values.
    const applicant = await User.findById(application.userId)
      .select("displayName whitelistStatus")
      .session(session)
      .lean();

    await User.updateOne(
      { _id: application.userId },
      { $set: { whitelistStatus: decision } },
      { session }
    );

    // Promote ordinary citizens only; staff keep their role.
    let promoted = false;
    if (decision === "approved") {
      const promotion = await User.updateOne(
        { _id: application.userId, role: "Citizen" },
        { $set: { role: "Whitelisted Citizen" } },
        { session }
      );
      promoted = promotion.modifiedCount === 1;
    }

    // Short values only: the answers and the review notes stay in the application.
    await recordAudit(
      {
        actorId: reviewerId,
        actorRole: reviewer?.role ?? "Unknown",
        actionType: decision === "approved" ? "application.approved" : "application.rejected",
        targetType: "Application",
        targetId: application._id.toString(),
        description: `${decision === "approved" ? "Approved" : "Rejected"} the whitelist application of ${applicant?.displayName ?? "a deleted account"}`,
        previousValues: {
          status: "pending",
          ...(applicant ? { whitelistStatus: applicant.whitelistStatus } : {}),
          ...(promoted ? { role: "Citizen" } : {})
        },
        newValues: {
          status: decision,
          whitelistStatus: decision,
          ...(promoted ? { role: "Whitelisted Citizen" } : {})
        }
      },
      session
    );
  });

  return reviewed;
};

export const isOwnApplication = async (
  applicationId: string,
  userId: string
): Promise<boolean> => {
  if (!mongoose.isValidObjectId(applicationId)) {
    return false;
  }

  const match = await WhitelistApplication.exists({
    _id: applicationId,
    userId
  });

  return match !== null;
};