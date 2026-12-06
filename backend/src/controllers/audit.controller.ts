import type { Request, Response, NextFunction } from "express";
import { z } from "zod";

import { AUDIT_MAX_PAGE, listAuditLogs } from "../services/audit.service.js";

const listSchema = z.strictObject({
  page: z.coerce.number().int().min(1).max(AUDIT_MAX_PAGE).default(1)
});

// GET /api/audit-logs?page=1  (200 entries per page)
export const getAuditLogs = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const viewerId = req.user?.id;

    if (!viewerId) {
      res.status(401).json({ success: false, message: "Authentication required" });
      return;
    }

    const parsed = listSchema.safeParse(req.query ?? {});

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: `The only allowed filter is page, a whole number from 1 to ${AUDIT_MAX_PAGE}.`
      });
      return;
    }

    const result = await listAuditLogs(viewerId, parsed.data.page);

    res.set("Cache-Control", "no-store");
    res.status(200).json({ success: true, ...result });
  } catch (error) {
    next(error);
  }
};
