import type { Request, Response, NextFunction } from "express";

// Any /api path that no route answered.
export const notFoundHandler = (_req: Request, res: Response): void => {
  res.status(404).json({ success: false, message: "Route not found." });
};

// Errors from express.json() (body-parser) carry a "type" and a 4xx status.
interface HttpError {
  type?: string;
  status?: number;
  statusCode?: number;
}

// Last middleware: turns every error into a short JSON answer.
// The details (stack, Mongo or JWT messages) go to the server console only.
export const errorHandler = (
  error: unknown,
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  // The answer has already started: let Express close the connection.
  if (res.headersSent) {
    next(error);
    return;
  }

  const httpError = (typeof error === "object" && error !== null ? error : {}) as HttpError;
  const status = httpError.status ?? httpError.statusCode ?? 500;

  if (httpError.type === "entity.parse.failed") {
    res.status(400).json({ success: false, message: "The request body is not valid JSON." });
    return;
  }

  if (httpError.type === "entity.too.large") {
    res.status(413).json({ success: false, message: "The request body is too large." });
    return;
  }

  // Other client errors from Express itself (bad encoding, etc.).
  if (status >= 400 && status < 500) {
    res.status(status).json({ success: false, message: "Invalid request." });
    return;
  }

  console.error(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl} failed:`, error);
  res.status(500).json({ success: false, message: "Internal server error." });
};
