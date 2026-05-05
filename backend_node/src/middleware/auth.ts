import type { NextFunction, Request, Response } from "express";
import { prisma } from "../prisma.js";
import { verifyAuthToken } from "../auth/jwt.js";

export type AuthedRequest = Request & { user: { id: string; email: string; name: string } };

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  try {
    const header = req.header("authorization") ?? "";
    const [kind, token] = header.split(" ");
    if (kind !== "Bearer" || !token) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const payload = verifyAuthToken(token);
    const user = await prisma.user.findUnique({
      where: { id: payload.userId },
      select: { id: true, email: true, name: true }
    });
    if (!user) return res.status(401).json({ error: "Unauthorized" });

    (req as AuthedRequest).user = user;
    next();
  } catch {
    return res.status(401).json({ error: "Unauthorized" });
  }
}

