import type { Request, Response, NextFunction } from "express";
import { z } from "zod";

import {
  createAnnouncement,
  deleteAnnouncement,
  isActiveAnnouncement,
  listActiveAnnouncements,
  listAllAnnouncements,
  updateAnnouncement
} from "../services/announcement.service.js";
import {
  hasPermission,
  loadPermissionCheck
} from "../services/permission.service.js";

// GET /api/announcements/active  (public)
export const getActive = async (
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    res.status(200).json({
      success: true,
      announcements: await listActiveAnnouncements()
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/announcements/manage  (Announcements:View)
// Also says what this user may do, so the page shows only the allowed buttons.
// The POST, PATCH and DELETE routes still check the permissions themselves.
export const getManage = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const userId = req.user?.id;

    if (!userId) {
      res.status(401).json({ success: false, message: "Authentication required" });
      return;
    }

    const [announcements, may] = await Promise.all([
      listAllAnnouncements(),
      loadPermissionCheck(userId)
    ]);

    res.set("Cache-Control", "no-store");
    res.status(200).json({
      success: true,
      announcements,
      can: {
        create: may("Announcements:Create"),
        edit: may("Announcements:Edit"),
        delete: may("Announcements:Delete"),
        publish: may("Announcements:Publish")
      }
    });
  } catch (error) {
    next(error);
  }
};

const day = z.union([z.literal(""), z.iso.date()]);

const announcementSchema = z
  .strictObject({
    title: z.string().trim().min(3).max(100),
    message: z.string().trim().min(5).max(500),
    active: z.boolean(),
    showOnHome: z.boolean(),
    dismissible: z.boolean(),
    startDate: day.default(""),
    endDate: day.default("")
  })
  .refine(
    data => !data.startDate || !data.endDate || data.startDate <= data.endDate,
    { message: "The end date must be after the start date." }
  );

const invalid = (res: Response): void => {
  res.status(400).json({
    success: false,
    message:
      "Title (3-100) and message (5-500) are required. Dates must be valid and the end date cannot be before the start date."
  });
};

// POST /api/announcements  (Announcements:Create; activating needs :Publish)
export const addAnnouncement = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const userId = req.user?.id;

    if (!userId) {
      res.status(401).json({ success: false, message: "Authentication required" });
      return;
    }

    const parsed = announcementSchema.safeParse(req.body ?? {});

    if (!parsed.success) {
      invalid(res);
      return;
    }

    if (
      parsed.data.active &&
      !(await hasPermission(userId, "Announcements:Publish"))
    ) {
      res.status(403).json({
        success: false,
        message: "You do not have permission to activate announcements."
      });
      return;
    }

    await createAnnouncement(parsed.data, userId);
    res.status(201).json({ success: true });
  } catch (error) {
    next(error);
  }
};

// PATCH /api/announcements/:id  (Announcements:Edit; live changes need :Publish)
export const editAnnouncement = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const userId = req.user?.id;

    if (!userId) {
      res.status(401).json({ success: false, message: "Authentication required" });
      return;
    }

    const parsed = announcementSchema.safeParse(req.body ?? {});

    if (!parsed.success) {
      invalid(res);
      return;
    }

    const id = String(req.params.id);
    const wasActive = await isActiveAnnouncement(id);

    if (wasActive === null) {
      res.status(404).json({ success: false, message: "Announcement not found." });
      return;
    }

    if (
      (parsed.data.active || wasActive) &&
      !(await hasPermission(userId, "Announcements:Publish"))
    ) {
      res.status(403).json({
        success: false,
        message: "You do not have permission to change live announcements."
      });
      return;
    }

    if (!(await updateAnnouncement(id, parsed.data, userId))) {
      res.status(404).json({ success: false, message: "Announcement not found." });
      return;
    }

    res.status(200).json({ success: true });
  } catch (error) {
    next(error);
  }
};

// DELETE /api/announcements/:id  (Announcements:Delete)
export const removeAnnouncement = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const userId = req.user?.id;

    if (!userId) {
      res.status(401).json({ success: false, message: "Authentication required" });
      return;
    }

    if (!(await deleteAnnouncement(String(req.params.id), userId))) {
      res.status(404).json({ success: false, message: "Announcement not found." });
      return;
    }

    res.status(200).json({ success: true });
  } catch (error) {
    next(error);
  }
};
