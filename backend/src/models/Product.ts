import mongoose, { Document, Schema } from "mongoose";

// 1 000 000 cents = 10 000 USD.
export const MAX_PRICE_CENTS = 1_000_000;

export interface IProduct extends Document {
  // Set once from the name, never changed: carts and links keep working.
  slug: string;
  name: string;
  category: string;
  description: string;
  // In CENTS, always a whole number (1499 = 14.99 USD). Never a decimal.
  price: number;
  currency: "USD";
  badge?: string;
  // https only, checked by the controller (Zod) before saving.
  image?: string;
  // External purchase link, https only. No payment is handled by this server.
  buyUrl?: string;
  active: boolean;
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const productSchema = new Schema<IProduct>(
  {
    slug: { type: String, required: true, unique: true, trim: true, maxlength: 100 },
    name: { type: String, required: true, trim: true, minlength: 3, maxlength: 80 },
    category: { type: String, required: true, trim: true, minlength: 2, maxlength: 40 },
    description: { type: String, required: true, trim: true, minlength: 10, maxlength: 1000 },
    price: {
      type: Number,
      required: true,
      min: 0,
      max: MAX_PRICE_CENTS,
      validate: {
        validator: Number.isInteger,
        message: "Price must be a whole number of cents."
      }
    },
    currency: { type: String, enum: ["USD"], default: "USD", required: true },
    badge: { type: String, trim: true, maxlength: 20 },
    image: { type: String, trim: true, maxlength: 500 },
    buyUrl: { type: String, trim: true, maxlength: 500 },
    active: { type: Boolean, required: true, default: false },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true }
  },
  { timestamps: true, versionKey: false }
);

// The public catalogue lists active products, newest first.
productSchema.index({ active: 1, createdAt: -1 });

export const Product = mongoose.model<IProduct>("Product", productSchema);
