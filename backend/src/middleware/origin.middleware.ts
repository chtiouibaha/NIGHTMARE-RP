import type { Request, Response, NextFunction } from "express";

import { getFrontendOrigin } from "../config/env.js";

export const requireTrustedOrigin = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  // Same normalized value as CORS (config/env.ts).
  if (req.headers.origin !== getFrontendOrigin()) {
    res.status(403).json({
      success: false,
      message: "Untrusted request origin."
    });
    return;
  }

  next();
};
