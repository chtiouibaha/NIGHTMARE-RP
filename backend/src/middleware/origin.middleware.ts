import type { Request, Response, NextFunction } from "express";

export const requireTrustedOrigin = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  const trustedOrigin = new URL(
    process.env.FRONTEND_URL || "http://localhost:4200"
  ).origin;

  if (req.headers.origin !== trustedOrigin) {
    res.status(403).json({
      success: false,
      message: "Untrusted request origin."
    });
    return;
  }

  next();
};