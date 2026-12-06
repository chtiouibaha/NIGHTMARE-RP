import mongoose, { Document, Schema } from "mongoose";

export type UserRole =
  | "Owner"
  | "Admin"
  | "Supervisor"
  | "Moderator"
  | "Whitelisted Citizen"
  | "Citizen";

export type AccountStatus =
  | "active"
  | "suspended"
  | "banned";

export type WhitelistStatus =
  | "not_applied"
  | "pending"
  | "approved"
  | "rejected";

export interface IUser extends Document {
  discordId: string;
  username: string;
  displayName: string;

  role: UserRole;
  accountStatus: AccountStatus;
  whitelistStatus: WhitelistStatus;

  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    discordId: {
      type: String,
      required: true,
      unique: true,
      trim: true
    },

    // Discord allows 32 characters; 64 keeps a safety margin
    // while still refusing oversized values from an outside service.
    username: {
      type: String,
      required: true,
      trim: true,
      maxlength: 64
    },

    displayName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 64
    },

    role: {
      type: String,
      enum: [
        "Owner",
        "Admin",
        "Supervisor",
        "Moderator",
        "Whitelisted Citizen",
        "Citizen"
      ],
      default: "Citizen",
      required: true
    },

    accountStatus: {
      type: String,
      enum: ["active", "suspended", "banned"],
      default: "active",
      required: true
    },

    whitelistStatus: {
      type: String,
      enum: ["not_applied", "pending", "approved", "rejected"],
      default: "not_applied",
      required: true
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

export const User = mongoose.model<IUser>("User", userSchema);
