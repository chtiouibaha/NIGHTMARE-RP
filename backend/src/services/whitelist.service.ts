import { User } from "../models/User.js";
import { WhitelistApplication } from "../models/WhitelistApplication.js";

export interface ApplicationInput {
  characterName: string;
  age: number;
  experience: string;
  scenario: string;
}

// Returns null when the user is not allowed to apply.
export const submitApplication = async (
  userId: string,
  input: ApplicationInput
) => {
  // Claim the "pending" status first, so two requests cannot both apply.
  const previous = await User.findOneAndUpdate(
    { _id: userId, whitelistStatus: { $in: ["not_applied", "rejected"] } },
    { $set: { whitelistStatus: "pending" } },
    { returnDocument: "before" }
  );

  if (!previous) {
    return null;
  }

  try {
    const application = await WhitelistApplication.create({
      ...input,
      userId
    });

    return { id: application.id as string, status: application.status };
  } catch (error) {
    await User.updateOne(
      { _id: userId },
      { $set: { whitelistStatus: previous.whitelistStatus } }
    );
    throw error;
  }
};