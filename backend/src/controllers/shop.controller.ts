import type { Request, Response, NextFunction } from "express";
import { z } from "zod";

import { MAX_PRICE_CENTS } from "../models/Product.js";
import { loadPermissionCheck } from "../services/permission.service.js";
import {
  createProduct,
  deleteProduct,
  getActiveProduct,
  listActiveProducts,
  listAllProducts,
  updateProduct
} from "../services/shop.service.js";

// "" (no link) or an https link with a real domain name: blocks javascript:,
// http:, IP addresses and localhost.
const httpsUrl = z
  .union([
    z.literal(""),
    z.url({ protocol: /^https$/, hostname: z.regexes.domain }).max(500)
  ])
  .default("");

// Same body for POST and PATCH (PATCH replaces the whole product).
// Unknown fields (slug, currency, createdBy, id...) are refused.
const productSchema = z.strictObject({
  name: z.string().trim().min(3).max(80),
  category: z.string().trim().min(2).max(40),
  description: z.string().trim().min(10).max(1000),
  price: z.int().min(0).max(MAX_PRICE_CENTS),
  badge: z.string().trim().max(20).default(""),
  image: httpsUrl,
  buyUrl: httpsUrl,
  active: z.boolean()
});

const FIELD_MESSAGES: Record<string, string> = {
  name: "Name must be 3 to 80 characters.",
  category: "Category must be 2 to 40 characters.",
  description: "Description must be 10 to 1000 characters.",
  price: `Price must be a whole number of cents from 0 to ${MAX_PRICE_CENTS} (1499 for $14.99).`,
  badge: "Badge can be 20 characters at most.",
  image: "Image must be empty or an https link.",
  buyUrl: "Purchase link must be empty or an https link.",
  active: "Active must be true or false."
};

// One clear message for the first wrong field.
const invalid = (res: Response, error: z.ZodError): void => {
  const issue = error.issues[0];
  const field = typeof issue?.path[0] === "string" ? issue.path[0] : "";
  const message =
    issue?.code === "unrecognized_keys"
      ? `Unknown field(s): ${issue.keys.join(", ")}. Allowed: ${Object.keys(FIELD_MESSAGES).join(", ")}.`
      : FIELD_MESSAGES[field] ?? "Invalid product.";

  res.status(400).json({ success: false, message });
};

// GET /api/shop/products  (public, active products only)
export const getPublicProducts = async (
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    res.status(200).json({ success: true, products: await listActiveProducts() });
  } catch (error) {
    next(error);
  }
};

// GET /api/shop/products/:slug  (public; inactive and missing give the same 404)
export const getPublicProduct = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const product = await getActiveProduct(String(req.params.slug));

    if (!product) {
      res.status(404).json({ success: false, message: "Product not found." });
      return;
    }

    res.status(200).json({ success: true, product });
  } catch (error) {
    next(error);
  }
};

// GET /api/shop/manage  (Shop:View)
// Also says what this user may do, so the page shows only the allowed buttons.
// The POST, PATCH and DELETE routes still check the permissions themselves.
export const getManageProducts = async (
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

    // The user's permissions are loaded once, then each flag is answered from memory.
    const [products, may] = await Promise.all([
      listAllProducts(),
      loadPermissionCheck(userId)
    ]);

    res.set("Cache-Control", "no-store");
    res.status(200).json({
      success: true,
      products,
      can: {
        create: may("Shop:Create"),
        edit: may("Shop:Edit"),
        delete: may("Shop:Delete")
      }
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/shop  (Shop:Create)
export const addProduct = async (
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

    const parsed = productSchema.safeParse(req.body ?? {});

    if (!parsed.success) {
      invalid(res, parsed.error);
      return;
    }

    const created = await createProduct(parsed.data, userId);
    res.status(201).json({ success: true, ...created });
  } catch (error) {
    next(error);
  }
};

// PATCH /api/shop/:id  (Shop:Edit)
export const editProduct = async (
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

    const parsed = productSchema.safeParse(req.body ?? {});

    if (!parsed.success) {
      invalid(res, parsed.error);
      return;
    }

    if (!(await updateProduct(String(req.params.id), parsed.data, userId))) {
      res.status(404).json({ success: false, message: "Product not found." });
      return;
    }

    res.status(200).json({ success: true });
  } catch (error) {
    next(error);
  }
};

// DELETE /api/shop/:id  (Shop:Delete)
export const removeProduct = async (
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

    if (!(await deleteProduct(String(req.params.id), userId))) {
      res.status(404).json({ success: false, message: "Product not found." });
      return;
    }

    res.status(200).json({ success: true });
  } catch (error) {
    next(error);
  }
};
