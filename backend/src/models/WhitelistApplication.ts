import mongoose, { Document, Schema } from "mongoose";

export interface IWhitelistApplication extends Document {
  userId: mongoose.Types.ObjectId;
  characterName: string;
  backstory: string;
  experience: string;
  status: "pending" | "approved" | "rejected";
  createdAt: Date;
  updatedAt: Date;
}

const whitelistApplicationSchema = new Schema<IWhitelistApplication>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    characterName: { type: String, required: true, trim: true },
    backstory: { type: String, required: true, trim: true },
    experience: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: ["pending", "approved", "rejected"],
      default: "pending",
      required: true
    }
  },
  { timestamps: true, versionKey: false }
);

// One pending application per user.
whitelistApplicationSchema.index(
  { userId: 1 },
  { unique: true, partialFilterExpression: { status: "pending" } }
);

export const WhitelistApplication = mongoose.model<IWhitelistApplication>(
  "WhitelistApplication",
  whitelistApplicationSchema
);