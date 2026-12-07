import mongoose, { Document, Schema } from "mongoose";

export interface IWhitelistApplication extends Document {
  userId: mongoose.Types.ObjectId;
  characterName: string;
  age: number;
  experience: string;
  scenario: string;
  status: "pending" | "approved" | "rejected";
  reviewNotes?: string;
  reviewedBy?: mongoose.Types.ObjectId;
  reviewedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const whitelistApplicationSchema = new Schema<IWhitelistApplication>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    characterName: { type: String, required: true, trim: true },
    age: { type: Number, required: true, min: 18, max: 99 },
    experience: { type: String, required: true, trim: true },
    scenario: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: ["pending", "approved", "rejected"],
      default: "pending",
      required: true
    },
    reviewNotes: { type: String, trim: true },
    reviewedBy: { type: Schema.Types.ObjectId, ref: "User" },
    reviewedAt: { type: Date }
  },
  { timestamps: true, versionKey: false }
);

// A player's applications, newest first (player history).
whitelistApplicationSchema.index({ userId: 1, createdAt: -1 });

// One pending application per user.
whitelistApplicationSchema.index(
  { userId: 1 },
  { unique: true, partialFilterExpression: { status: "pending" } }
);

export const WhitelistApplication = mongoose.model<IWhitelistApplication>(
  "WhitelistApplication",
  whitelistApplicationSchema
);