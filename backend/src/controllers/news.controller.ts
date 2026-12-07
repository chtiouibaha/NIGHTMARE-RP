import type { Request, Response, NextFunction } from "express";
import { z } from "zod";

import {
  createNews,
  deleteNews,
  getPublishedArticle,
  isPublished,
  listAllNews,
  listPublishedNews,
  updateNews
} from "../services/news.service.js";
import {
  hasPermission,
  loadPermissionCheck
} from "../services/permission.service.js";

// GET /api/news  (public)
export const getPublicNews = async (
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    res.status(200).json({ success: true, articles: await listPublishedNews() });
  } catch (error) {
    next(error);
  }
};

// GET /api/news/article/:slug  (public)
export const getPublicArticle = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const article = await getPublishedArticle(String(req.params.slug));

    if (!article) {
      res.status(404).json({ success: false, message: "Article not found." });
      return;
    }

    res.status(200).json({ success: true, article });
  } catch (error) {
    next(error);
  }
};

// GET /api/news/manage  (News:View)
// Also says what this user may do, so the page shows only the allowed buttons.
// The POST, PATCH and DELETE routes still check the permissions themselves.
export const getManageNews = async (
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

    const [articles, may] = await Promise.all([
      listAllNews(),
      loadPermissionCheck(userId)
    ]);

    res.set("Cache-Control", "no-store");
    res.status(200).json({
      success: true,
      articles,
      can: {
        create: may("News:Create"),
        edit: may("News:Edit"),
        delete: may("News:Delete"),
        publish: may("News:Publish")
      }
    });
  } catch (error) {
    next(error);
  }
};

const articleSchema = z.strictObject({
  title: z.string().trim().min(3).max(150),
  summary: z.string().trim().min(10).max(300),
  content: z.string().trim().min(20).max(10000),
  category: z.enum(["update", "event", "announcement"]),
  // Only https links: blocks javascript: and other unsafe schemes.
  coverImage: z
    .union([
      z.literal(""),
      z.url({ protocol: /^https$/, hostname: z.regexes.domain }).max(500)
    ])
    .default(""),
  status: z.enum(["draft", "published"])
});

const invalid = (res: Response): void => {
  res.status(400).json({
    success: false,
    message:
      "Title (3-150), summary (10-300), content (20-10000), a valid category and status are required. Cover image must be an https link."
  });
};

// POST /api/news  (News:Create; publishing also needs News:Publish)
export const addNews = async (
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

    const parsed = articleSchema.safeParse(req.body ?? {});

    if (!parsed.success) {
      invalid(res);
      return;
    }

    if (
      parsed.data.status === "published" &&
      !(await hasPermission(userId, "News:Publish"))
    ) {
      res.status(403).json({
        success: false,
        message: "You do not have permission to publish articles."
      });
      return;
    }

    const id = await createNews(parsed.data, userId);
    res.status(201).json({ success: true, id });
  } catch (error) {
    next(error);
  }
};

// PATCH /api/news/:id  (News:Edit; changing publication state needs News:Publish)
export const editNews = async (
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

    const parsed = articleSchema.safeParse(req.body ?? {});

    if (!parsed.success) {
      invalid(res);
      return;
    }

    const id = String(req.params.id);
    const wasPublished = await isPublished(id);

    if (wasPublished === null) {
      res.status(404).json({ success: false, message: "Article not found." });
      return;
    }

    const nowPublished = parsed.data.status === "published";

    if (
      (nowPublished || wasPublished) &&
      !(await hasPermission(userId, "News:Publish"))
    ) {
      res.status(403).json({
        success: false,
        message: "You do not have permission to change published articles."
      });
      return;
    }

    const result = await updateNews(id, parsed.data, userId);

    if (result === "not_found") {
      res.status(404).json({ success: false, message: "Article not found." });
      return;
    }

    res.status(200).json({ success: true });
  } catch (error) {
    next(error);
  }
};

// DELETE /api/news/:id  (News:Delete)
export const removeNews = async (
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

    const deleted = await deleteNews(String(req.params.id), userId);

    if (!deleted) {
      res.status(404).json({ success: false, message: "Article not found." });
      return;
    }

    res.status(200).json({ success: true });
  } catch (error) {
    next(error);
  }
};
