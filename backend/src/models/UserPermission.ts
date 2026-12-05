import mongoose, { Document, Schema } from "mongoose";

export interface IUserPermission extends Document {
  userId: mongoose.Types.ObjectId;
  permissionKey: string;
  effect: "allow" | "deny";
  createdAt: Date;
  updatedAt: Date;
}

const userPermissionSchema = new Schema<IUserPermission>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true
    },

    permissionKey: {
      type: String,
      required: true,
      trim: true,
      lowercase: true
    },

    effect: {
      type: String,
      enum: ["allow", "deny"],
      required: true
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

userPermissionSchema.index(
  { userId: 1, permissionKey: 1 },
  { unique: true }
);

export const UserPermission = mongoose.model<IUserPermission>(
  "UserPermission",
  userPermissionSchema
);
