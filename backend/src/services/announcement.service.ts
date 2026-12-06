import mongoose from "mongoose";

import { Announcement } from "../models/Announcement.js";

export interface AnnouncementInput {
  title: string;
  message: string;
  active: boolean;
  showOnHome: boolean;
  dismissible: boolean;
  startDate: string; // YYYY-MM-DD or ""
  endDate: string; // YYYY-MM-DD or ""
}

const toDates = (input: AnnouncementInput) => ({
  startsAt: input.startDate ? new Date(`${input.startDate}T00:00:00.000Z`) : undefined,
  endsAt: input.endDate ? new Date(`${input.endDate}T23:59:59.999Z`) : undefined
});

// Public: live notices for the homepage.
export const listActiveAnnouncements = async () => {
  const now = new Date();

  const items = await Announcement.find({
    active: true,
    showOnHome: true,
    $and: [
      { $or: [{ startsAt: { $exists: false } }, { startsAt: null }, { startsAt: { $lte: now } }] },
      { $or: [{ endsAt: { $exists: false } }, { endsAt: null }, { endsAt: { $gte: now } }] }
    ]
  })
    .sort({ createdAt: -1 })
    .limit(5)
    .lean();

  return items.map(item => ({
    id: item._id.toString(),
    title: item.title,
    message: item.message,
    dismissible: item.dismissible
  }));
};

// Staff: every notice.
export const listAllAnnouncements = async () => {
  const items = await Announcement.find()
    .sort({ createdAt: -1 })
    .limit(200)
    .lean();

  return items.map(item => ({
    id: item._id.toString(),
    title: item.title,
    message: item.message,
    active: item.active,
    showOnHome: item.showOnHome,
    dismissible: item.dismissible,
    startDate: item.startsAt ? item.startsAt.toISOString().slice(0, 10) : "",
    endDate: item.endsAt ? item.endsAt.toISOString().slice(0, 10) : ""
  }));
};

export const createAnnouncement = async (
  input: AnnouncementInput,
  userId: string
): Promise<void> => {
  await Announcement.create({
    title: input.title,
    message: input.message,
    active: input.active,
    showOnHome: input.showOnHome,
    dismissible: input.dismissible,
    ...toDates(input),
    createdBy: userId
  });
};

export const isActiveAnnouncement = async (id: string): Promise<boolean | null> => {
  if (!mongoose.isValidObjectId(id)) {
    return null;
  }

  const item = await Announcement.findById(id).select("active");
  return item ? item.active : null;
};

export const updateAnnouncement = async (
  id: string,
  input: AnnouncementInput
): Promise<boolean> => {
  if (!mongoose.isValidObjectId(id)) {
    return false;
  }

  const dates = toDates(input);
  const set: Record<string, unknown> = {
    title: input.title,
    message: input.message,
    active: input.active,
    showOnHome: input.showOnHome,
    dismissible: input.dismissible
  };
  const unset: Record<string, ""> = {};

  // An emptied date field removes the date.
  if (dates.startsAt) set.startsAt = dates.startsAt;
  else unset.startsAt = "";
  if (dates.endsAt) set.endsAt = dates.endsAt;
  else unset.endsAt = "";

  const result = await Announcement.updateOne(
    { _id: id },
    { $set: set, $unset: unset }
  );

  return result.matchedCount === 1;
};

export const deleteAnnouncement = async (id: string): Promise<boolean> => {
  if (!mongoose.isValidObjectId(id)) {
    return false;
  }

  const result = await Announcement.deleteOne({ _id: id });
  return result.deletedCount === 1;
};
