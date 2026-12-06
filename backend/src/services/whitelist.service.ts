import mongoose from "mongoose";

import { User } from "../models/User.js";
import { WhitelistApplication } from "../models/WhitelistApplication.js";

export interface ApplicationInput {
  characterName: string;
  age: number;
  experience: string;
  scenario: string;
}

export interface SubmittedApplication {
  id: string;
  status: string;
}

// Returns null when the user is not allowed to apply.
export const submitApplication = async (
  userId: string,
  input: ApplicationInput
): Promise<SubmittedApplication | null> => {
  let result: SubmittedApplication | null = null;

  // The "pending" status and the application are saved together, or neither is:
  // if creating the application fails, MongoDB undoes the status change itself.
  await mongoose.connection.transaction(async session => {
    // Claim the "pending" status first, so two requests cannot both apply.
    const previous = await User.findOneAndUpdate(
      { _id: userId, whitelistStatus: { $in: ["not_applied", "rejected"] } },
      { $set: { whitelistStatus: "pending" } },
      { returnDocument: "before", session }
    );

    if (!previous) {
      return;
    }

    const [application] = await WhitelistApplication.create(
      [{ ...input, userId }],
      { session }
    );

    result = { id: application.id as string, status: application.status };
  });

  return result;
};
