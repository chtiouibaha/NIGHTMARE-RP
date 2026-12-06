import { randomBytes } from "node:crypto";
import mongoose from "mongoose";

import {
  NewsArticle,
  type INewsArticle,
  type NewsCategory,
  type NewsStatus
} from "../models/NewsArticle.js";
import { actorRoleOf, recordAudit } from "./audit.service.js";

type PersonName = { displayName: string } | null;

const makeSlug = (title: string): string => {
  const base = title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);

  // A short random suffix keeps slugs unique and unguessable for drafts.
  return `${base || "article"}-${randomBytes(3).toString("hex")}`;
};

const toPublic = (article: {
  slug: string;
  title: string;
  summary: string;
  category: NewsCategory;
  coverImage?: string;
  publishedAt?: Date;
  authorId?: PersonName;
}) => ({
  slug: article.slug,
  title: article.title,
  summary: article.summary,
  category: article.category,
  coverImage: article.coverImage ?? "",
  publishedAt: article.publishedAt ?? null,
  author: article.authorId?.displayName ?? "NIGHTMARE Staff"
});

// Public: published articles only.
export const listPublishedNews = async () => {
  const articles = await NewsArticle.find({ status: "published" })
    .sort({ publishedAt: -1 })
    .limit(50)
    .populate<{ authorId: PersonName }>("authorId", "displayName")
    .lean();

  return articles.map(toPublic);
};

export const getPublishedArticle = async (slug: string) => {
  const article = await NewsArticle.findOne({ slug, status: "published" })
    .populate<{ authorId: PersonName }>("authorId", "displayName")
    .lean();

  return article ? { ...toPublic(article), content: article.content } : null;
};

// Staff: every article, drafts included.
export const listAllNews = async () => {
  const articles = await NewsArticle.find()
    .sort({ createdAt: -1 })
    .limit(200)
    .populate<{ authorId: PersonName }>("authorId", "displayName")
    .lean();

  return articles.map(article => ({
    id: article._id.toString(),
    ...toPublic(article),
    content: article.content,
    status: article.status,
    createdAt: article.createdAt
  }));
};

export interface NewsInput {
  title: string;
  summary: string;
  content: string;
  category: NewsCategory;
  coverImage?: string;
  status: NewsStatus;
}

// The journal keeps only the title and the publication state, never the text.
export const createNews = async (input: NewsInput, authorId: string) => {
  const actorRole = await actorRoleOf(authorId);
  let id = "";

  await mongoose.connection.transaction(async session => {
    const [article] = await NewsArticle.create(
      [
        {
          ...input,
          coverImage: input.coverImage || undefined,
          slug: makeSlug(input.title),
          publishedAt: input.status === "published" ? new Date() : undefined,
          authorId
        }
      ],
      { session }
    );

    id = article.id as string;

    await recordAudit(
      {
        actorId: authorId,
        actorRole,
        actionType: "news.created",
        targetType: "NewsArticle",
        targetId: id,
        description: `Created news article "${article.title}"`,
        newValues: { title: article.title, status: article.status }
      },
      session
    );
  });

  return id;
};

// Returns "not_found" or "updated".
export const updateNews = async (
  id: string,
  input: NewsInput,
  actorId: string
): Promise<"updated" | "not_found"> => {
  if (!mongoose.isValidObjectId(id)) {
    return "not_found";
  }

  const actorRole = await actorRoleOf(actorId);
  let result: "updated" | "not_found" = "not_found";

  await mongoose.connection.transaction(async session => {
    const article = await NewsArticle.findById(id).session(session);

    if (!article) {
      return;
    }

    const previous = { title: article.title, status: article.status };

    article.title = input.title;
    article.summary = input.summary;
    article.content = input.content;
    article.category = input.category;
    article.coverImage = input.coverImage || undefined;

    // The publication date is set the first time an article goes live.
    if (input.status === "published" && !article.publishedAt) {
      article.publishedAt = new Date();
    }
    article.status = input.status;

    await article.save({ session });

    await recordAudit(
      {
        actorId,
        actorRole,
        actionType: "news.updated",
        targetType: "NewsArticle",
        targetId: id,
        description: `Edited news article "${article.title}"`,
        previousValues: previous,
        newValues: { title: article.title, status: article.status }
      },
      session
    );

    result = "updated";
  });

  return result;
};

export const deleteNews = async (id: string, actorId: string): Promise<boolean> => {
  if (!mongoose.isValidObjectId(id)) {
    return false;
  }

  const actorRole = await actorRoleOf(actorId);
  let deleted = false;

  await mongoose.connection.transaction(async session => {
    const article = await NewsArticle.findOneAndDelete({ _id: id }, { session })
      .select("title status")
      .lean();

    if (!article) {
      return;
    }

    await recordAudit(
      {
        actorId,
        actorRole,
        actionType: "news.deleted",
        targetType: "NewsArticle",
        targetId: id,
        description: `Deleted news article "${article.title}"`,
        previousValues: { title: article.title, status: article.status }
      },
      session
    );

    deleted = true;
  });

  return deleted;
};

export const isPublished = async (id: string): Promise<boolean | null> => {
  if (!mongoose.isValidObjectId(id)) {
    return null;
  }

  const article = await NewsArticle.findById(id).select("status");
  return article ? article.status === "published" : null;
};

export type { INewsArticle };
