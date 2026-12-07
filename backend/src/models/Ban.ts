import mongoose, { Document, Schema } from "mongoose";

export type BanType = "temporary" | "permanent";
export type BanStatus = "active" | "lifted" | "expired";

export interface IBan extends Document {
  userId: mongoose.Types.ObjectId;
  reason: string;
  type: BanType;
  startsAt: Date;
  expiresAt?: Date;
  status: BanStatus;
  createdBy: mongoose.Types.ObjectId;
  liftedBy?: mongoose.Types.ObjectId;
  liftedAt?: Date;
  liftNotes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const banSchema = new Schema<IBan>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    reason: { type: String, required: true, trim: true, maxlength: 500 },
    type: { type: String, enum: ["temporary", "permanent"], required: true },
    startsAt: { type: Date, required: true, default: Date.now },
    expiresAt: { type: Date },
    status: {
      type: String,
      enum: ["active", "lifted", "expired"],
      default: "active",
      required: true
    },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    liftedBy: { type: Schema.Types.ObjectId, ref: "User" },
    liftedAt: { type: Date },
    liftNotes: { type: String, trim: true, maxlength: 1000 }
  },
  { timestamps: true, versionKey: false }
);

// A player's bans, newest first (player history).
banSchema.index({ userId: 1, createdAt: -1 });

// One active ban per user.
banSchema.index(
  { userId: 1 },
  { unique: true, partialFilterExpression: { status: "active" } }
);

export const Ban = mongoose.model<IBan>("Ban", banSchema);
