import mongoose from "mongoose";
import jwt from "jsonwebtoken";

export const createAccessToken = (userId: string): string => {
  if (!mongoose.isValidObjectId(userId)) {
    throw new Error("Invalid user ID.");
  }

  const secret = process.env.JWT_ACCESS_SECRET;
  const issuer = process.env.JWT_ISSUER;
  const audience = process.env.JWT_AUDIENCE;

  if (!secret || !issuer || !audience) {
    throw new Error("JWT configuration is missing.");
  }

  return jwt.sign(
    {},
    secret,
    {
      algorithm: "HS256",
      subject: userId,
      issuer,
      audience,
      expiresIn: "15m"
    }
  );
};