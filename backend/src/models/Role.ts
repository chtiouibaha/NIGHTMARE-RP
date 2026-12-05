
import mongoose, { Document, Schema } from "mongoose";

export const SYSTEM_ROLES = [
  "Owner",
  "Admin",
  "Supervisor",
  "Moderator",
  "Whitelisted Citizen",
  "Citizen"
] as const;

export type UserRole = (typeof SYSTEM_ROLES)[number];

export interface IRole extends Document {
  name: UserRole;
  displayName: string;
  description: string;
  permissions: string[];
  isSystemRole: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const roleSchema = new Schema<IRole>(
  {
    name: {
      type: String,
      enum: SYSTEM_ROLES,
      required: true,
      unique: true
    },

    displayName: {
      type: String,
      required: true,
      trim: true
    },

    description: {
      type: String,
      default: ""
    },

    permissions: {
      type: [String],
      default: []
    },

    isSystemRole: {
      type: Boolean,
      default: true
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

export const Role = mongoose.model<IRole>("Role", roleSchema);
