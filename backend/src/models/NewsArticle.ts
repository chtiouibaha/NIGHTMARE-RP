import mongoose, { Document, Schema } from "mongoose";

export type NewsCategory = "update" | "event" | "announcement";
export type NewsStatus = "draft" | "published";

export interface INewsArticle extends Document {
  slug: string;
  title: string;
  summary: string;
  content: string;
  category: NewsCategory;
  coverImage?: string;
  status: NewsStatus;
  publishedAt?: Date;
  authorId: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const newsArticleSchema = new Schema<INewsArticle>(
  {
    slug: { type: String, required: true, unique: true, trim: true },
    title: { type: String, required: true, trim: true, maxlength: 150 },
    summary: { type: String, required: true, trim: true, maxlength: 300 },
    content: { type: String, required: true, trim: true, maxlength: 10000 },
    category: {
      type: String,
      enum: ["update", "event", "announcement"],
      required: true
    },
    coverImage: { type: String, trim: true, maxlength: 500 },
    status: {
      type: String,
      enum: ["draft", "published"],
      default: "draft",
      required: true
    },
    publishedAt: { type: Date },
    authorId: { type: Schema.Types.ObjectId, ref: "User", required: true }
  },
  { timestamps: true, versionKey: false }
);

newsArticleSchema.index({ status: 1, publishedAt: -1 });

export const NewsArticle = mongoose.model<INewsArticle>(
  "NewsArticle",
  newsArticleSchema
);
