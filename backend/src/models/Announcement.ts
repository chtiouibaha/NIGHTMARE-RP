import mongoose, { Document, Schema } from "mongoose";

export interface IAnnouncement extends Document {
  title: string;
  message: string;
  active: boolean;
  showOnHome: boolean;
  dismissible: boolean;
  startsAt?: Date;
  endsAt?: Date;
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const announcementSchema = new Schema<IAnnouncement>(
  {
    title: { type: String, required: true, trim: true, maxlength: 100 },
    message: { type: String, required: true, trim: true, maxlength: 500 },
    active: { type: Boolean, default: false, required: true },
    showOnHome: { type: Boolean, default: true, required: true },
    dismissible: { type: Boolean, default: true, required: true },
    startsAt: { type: Date },
    endsAt: { type: Date },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true }
  },
  { timestamps: true, versionKey: false }
);

export const Announcement = mongoose.model<IAnnouncement>(
  "Announcement",
  announcementSchema
);
