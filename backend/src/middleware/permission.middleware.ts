import {
  Request,
  Response,
  NextFunction
} from "express";

import {
  PERMISSION_ACTIONS,
  type PermissionModule
} from "../constants/permissions.js";

import { toPermissionKey } from "../utils/permission-key.js";
import { hasPermission } from "../services/permission.service.js";

type ActionFor<M extends PermissionModule> =
  (typeof PERMISSION_ACTIONS)[M][number];

export const requirePermission = <M extends PermissionModule>(
  module: M,
  action: ActionFor<M>
) => {
  const permissionKey = toPermissionKey(module, action);

  return async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const userId = req.user?.id;

      if (!userId) {
        res.status(401).json({
          success: false,
          message: "Authentication required"
        });
        return;
      }

      const allowed = await hasPermission(
        userId,
        permissionKey
      );

      if (!allowed) {
        res.status(403).json({
          success: false,
          message: "You do not have permission to perform this action"
        });
        return;
      }

      next();
    } catch (error) {
      next(error);
    }
  };
};