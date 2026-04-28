import jwt from "jsonwebtoken";
import type { NextFunction, Request, Response } from "express";
import { env } from "./env.js";
import type { UserRole } from "./agent/types.js";

export interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    email: string;
    tenantId: string;
    role: UserRole;
    scopes: string[];
  };
}

export function signToken(payload: { id: string; email: string; tenantId: string; role: UserRole; scopes: string[] }) {
  return jwt.sign(payload, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions["expiresIn"],
  });
}

export function authMiddleware(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const token = header.slice("Bearer ".length);

  try {
    const decoded = jwt.verify(token, env.JWT_SECRET) as {
      id: string;
      email: string;
      tenantId?: string;
      role?: UserRole;
      scopes?: string[];
    };
    req.user = {
      id: decoded.id,
      email: decoded.email,
      tenantId: decoded.tenantId ?? "default",
      role: decoded.role ?? "user",
      scopes: decoded.scopes ?? ["agent:run", "tool:knowledge_lookup"],
    };
    return next();
  } catch {
    return res.status(401).json({ error: "Invalid token" });
  }
}
