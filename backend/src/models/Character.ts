import mongoose, { Document, Schema } from "mongoose";

export type CharacterStatus = "active" | "inactive";

export interface ICharacter extends Document {
  userId: mongoose.Types.ObjectId;
  citizenId: string;
  firstName: string;
  lastName: string;
  dateOfBirth: Date;
  gender: "male" | "female";
  status: CharacterStatus;
  createdAt: Date;
  updatedAt: Date;
}

const characterSchema = new Schema<ICharacter>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true
    },

    citizenId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true
    },

    firstName: {
      type: String,
      required: true,
      trim: true
    },

    lastName: {
      type: String,
      required: true,
      trim: true
    },

    dateOfBirth: {
      type: Date,
      required: true
    },

    gender: {
      type: String,
      enum: ["male", "female"],
      required: true
    },

    status: {
      type: String,
      enum: ["active", "inactive"],
      default: "active",
      required: true
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

export const Character = mongoose.model<ICharacter>(
  "Character",
  characterSchema
);
