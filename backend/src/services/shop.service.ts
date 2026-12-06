import { randomBytes } from "node:crypto";
import mongoose from "mongoose";

import { Product, type IProduct } from "../models/Product.js";
import { actorRoleOf, recordAudit } from "./audit.service.js";

type PersonName = { displayName: string } | null;

// What the staff form sends (already checked by the controller).
// Empty optional fields arrive as "" and are stored as "absent".
export interface ProductInput {
  name: string;
  category: string;
  description: string;
  price: number; // cents
  badge: string;
  image: string;
  buyUrl: string;
  active: boolean;
}

// Slugs contain only lowercase letters, digits and dashes.
export const SLUG_PATTERN = /^[a-z0-9-]{1,100}$/;

const makeSlug = (name: string): string => {
  const base = name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);

  // A short random suffix keeps slugs unique.
  return `${base || "product"}-${randomBytes(3).toString("hex")}`;
};

// The journal keeps only the name and the price in cents, as text.
const auditValues = (product: { name: string; price: number }) => ({
  name: product.name,
  priceCents: String(product.price)
});

// Public fields only: no id, no active flag, no creator.
const toPublic = (product: {
  slug: string;
  name: string;
  category: string;
  description: string;
  price: number;
  currency: string;
  badge?: string;
  image?: string;
  buyUrl?: string;
}) => ({
  slug: product.slug,
  name: product.name,
  category: product.category,
  description: product.description,
  price: product.price,
  currency: product.currency,
  badge: product.badge ?? "",
  image: product.image ?? "",
  buyUrl: product.buyUrl ?? ""
});

// Fields copied from the form; "" becomes undefined (the field is removed).
const toFields = (input: ProductInput) => ({
  name: input.name,
  category: input.category,
  description: input.description,
  price: input.price,
  badge: input.badge || undefined,
  image: input.image || undefined,
  buyUrl: input.buyUrl || undefined,
  active: input.active
});

// Public: active products only.
export const listActiveProducts = async () => {
  const products = await Product.find({ active: true })
    .sort({ createdAt: -1 })
    .limit(200)
    .lean();

  return products.map(toPublic);
};

// Public: null when the product does not exist or is not active.
export const getActiveProduct = async (slug: string) => {
  if (!SLUG_PATTERN.test(slug)) {
    return null;
  }

  const product = await Product.findOne({ slug, active: true }).lean();
  return product ? toPublic(product) : null;
};

// Staff: every product, inactive ones included.
export const listAllProducts = async () => {
  const products = await Product.find()
    .sort({ createdAt: -1 })
    .limit(200)
    .populate<{ createdBy: PersonName }>("createdBy", "displayName")
    .lean();

  return products.map(product => ({
    id: product._id.toString(),
    ...toPublic(product),
    active: product.active,
    createdBy: product.createdBy?.displayName ?? null,
    createdAt: product.createdAt,
    updatedAt: product.updatedAt
  }));
};

// Returns the new product's id and slug.
export const createProduct = async (input: ProductInput, actorId: string) => {
  const actorRole = await actorRoleOf(actorId);
  let created = { id: "", slug: "" };

  // The product and its journal entry are saved together, or not at all.
  await mongoose.connection.transaction(async session => {
    const [product] = await Product.create(
      [{ ...toFields(input), slug: makeSlug(input.name), currency: "USD", createdBy: actorId }],
      { session }
    );

    created = { id: product._id.toString(), slug: product.slug };

    await recordAudit(
      {
        actorId,
        actorRole,
        actionType: "shop.product_created",
        targetType: "Product",
        targetId: created.id,
        description: `Created product "${product.name}"`,
        newValues: auditValues(product)
      },
      session
    );
  });

  return created;
};

// Returns false when there is no product with this id.
export const updateProduct = async (
  id: string,
  input: ProductInput,
  actorId: string
): Promise<boolean> => {
  if (!mongoose.isValidObjectId(id)) {
    return false;
  }

  const actorRole = await actorRoleOf(actorId);
  let updated = false;

  await mongoose.connection.transaction(async session => {
    const product = await Product.findById(id).session(session);

    if (!product) {
      return;
    }

    const previous = auditValues(product);

    // The slug and the creator never change.
    const fields = toFields(input);
    for (const key of Object.keys(fields) as (keyof typeof fields)[]) {
      product.set(key, fields[key]);
    }

    await product.save({ session });

    await recordAudit(
      {
        actorId,
        actorRole,
        actionType: "shop.product_updated",
        targetType: "Product",
        targetId: id,
        description: `Edited product "${product.name}"`,
        previousValues: previous,
        newValues: auditValues(product)
      },
      session
    );

    updated = true;
  });

  return updated;
};

// Returns false when there is no product with this id.
export const deleteProduct = async (id: string, actorId: string): Promise<boolean> => {
  if (!mongoose.isValidObjectId(id)) {
    return false;
  }

  const actorRole = await actorRoleOf(actorId);
  let deleted = false;

  await mongoose.connection.transaction(async session => {
    const product = await Product.findOneAndDelete({ _id: id }, { session })
      .select("name price")
      .lean();

    if (!product) {
      return;
    }

    await recordAudit(
      {
        actorId,
        actorRole,
        actionType: "shop.product_deleted",
        targetType: "Product",
        targetId: id,
        description: `Deleted product "${product.name}"`,
        previousValues: auditValues(product)
      },
      session
    );

    deleted = true;
  });

  return deleted;
};

export type { IProduct };
