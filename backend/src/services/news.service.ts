import { randomBytes } from "node:crypto";
import mongoose from "mongoose";

import {
  NewsArticle,
  type INewsArticle,
  type NewsCategory,
  type NewsStatus
} from "../models/NewsArticle.js";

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

export const createNews = async (input: NewsInput, authorId: string) => {
  const article = await NewsArticle.create({
    ...input,
    coverImage: input.coverImage || undefined,
    slug: makeSlug(input.title),
    publishedAt: input.status === "published" ? new Date() : undefined,
    authorId
  });

  return article.id as string;
};

// Returns "not_found" or "updated".
export const updateNews = async (
  id: string,
  input: NewsInput
): Promise<"updated" | "not_found"> => {
  if (!mongoose.isValidObjectId(id)) {
    return "not_found";
  }

  const article = await NewsArticle.findById(id);

  if (!article) {
    return "not_found";
  }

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

  await article.save();
  return "updated";
};

export const deleteNews = async (id: string): Promise<boolean> => {
  if (!mongoose.isValidObjectId(id)) {
    return false;
  }

  const result = await NewsArticle.deleteOne({ _id: id });
  return result.deletedCount === 1;
};

export const isPublished = async (id: string): Promise<boolean | null> => {
  if (!mongoose.isValidObjectId(id)) {
    return null;
  }

  const article = await NewsArticle.findById(id).select("status");
  return article ? article.status === "published" : null;
};

export type { INewsArticle };
