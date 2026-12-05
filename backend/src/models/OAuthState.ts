import mongoose, { Document, Schema } from "mongoose";

export interface IOAuthState extends Document {
  stateHash: string;
  expiresAt: Date;
  createdAt: Date;
}

const oauthStateSchema = new Schema<IOAuthState>(
  {
    stateHash: {
      type: String,
      required: true,
      unique: true,
      index: true
    },

    expiresAt: {
      type: Date,
      required: true
    }
  },
  {
    timestamps: {
      createdAt: true,
      updatedAt: false
    },
    versionKey: false
  }
);

// Automatically remove expired OAuth states.
oauthStateSchema.index(
  { expiresAt: 1 },
  { expireAfterSeconds: 0 }
);

export const OAuthState = mongoose.model<IOAuthState>(
  "OAuthState",
  oauthStateSchema
);