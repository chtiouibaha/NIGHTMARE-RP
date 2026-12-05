import type {
  PermissionModule,
  PermissionAction
} from "../constants/permissions.js";

export const toPermissionKey = (
  module: PermissionModule,
  action: PermissionAction
): string => {
  return `${module}:${action}`;
};