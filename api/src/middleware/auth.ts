import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";

const JWT_SECRET = process.env.JWT_SECRET ?? "fallback_secret_do_not_use_in_prod";

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.header("Authorization");
  const internalKey = process.env.INTERNAL_API_KEY;
  if (authHeader && internalKey && authHeader === `Bearer ${internalKey}`) {
    (req as Request & { user?: unknown }).user = { username: "cli_user", role: "admin" };
    next();
    return;
  }

  const cookies = req.cookies as Record<string, unknown>;
  const token = typeof cookies.token === "string" ? cookies.token : undefined;
  if (!token) {
    if (process.env.NODE_ENV === "test" || process.env.ENABLE_AUTH === "false" || !process.env.ENABLE_AUTH) {
      (req as Request & { user?: unknown }).user = { username: "local_user", role: "admin" };
      next();
      return;
    }
    res.status(401).json({ error: "Authentication required" });
    return;
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    (req as Request & { user?: unknown }).user = decoded;
    next();
  } catch {
    res.status(401).json({ error: "Invalid or expired token" });
  }
}
