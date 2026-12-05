import type { Request, Response, NextFunction } from "express";
import mongoose from "mongoose";
import jwt, { type JwtPayload } from "jsonwebtoken";

import { User } from "../models/User.js";
import { getAccessTokenCookie } from "../utils/auth-cookie.js";

interface AccessTokenPayload extends JwtPayload {
  sub?: string;
}

export const authenticate = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const authHeader = req.headers.authorization;

    let token: string | null = null;

    if (authHeader) {
      if (!authHeader.startsWith("Bearer ")) {
        res.status(401).json({
          success: false,
          message: "Invalid authorization header."
        });
        return;
      }

      token = authHeader.slice(7).trim();
    } else {
      token = getAccessTokenCookie(req);
    }

    if (!token) {
      res.status(401).json({
        success: false,
        message: "Authentication token is required."
      });
      return;
    }

    const secret = process.env.JWT_ACCESS_SECRET;
    const issuer = process.env.JWT_ISSUER;
    const audience = process.env.JWT_AUDIENCE;

    if (!secret || !issuer || !audience) {
      throw new Error("JWT configuration is missing.");
    }

    let decoded: string | JwtPayload;

    try {
      decoded = jwt.verify(token, secret, {
        algorithms: ["HS256"],
        issuer,
        audience
      });
    } catch {
      res.status(401).json({
        success: false,
        message: "Invalid or expired authentication token."
      });
      return;
    }

    if (
      typeof decoded === "string" ||
      typeof (decoded as AccessTokenPayload).sub !== "string" ||
      !mongoose.isValidObjectId(decoded.sub)
    ) {
      res.status(401).json({
        success: false,
        message: "Invalid authentication token."
      });
      return;
    }

    const user = await User.findById(decoded.sub)
      .select("_id accountStatus");

    if (!user) {
      res.status(401).json({
        success: false,
        message: "User account not found."
      });
      return;
    }

    if (user.accountStatus !== "active") {
      res.status(403).json({
        success: false,
        message: "Your account is not active."
      });
      return;
    }

    req.user = {
      id: user.id
    };

    next();
  } catch (error) {
    next(error);
  }
};