import type { NextFunction, Response } from "express";
import { ProjectRole } from "@prisma/client";
import { prisma } from "../prisma.js";
import type { AuthedRequest } from "./auth.js";

export async function requireProjectMember(req: AuthedRequest, res: Response, next: NextFunction) {
  const projectId = String(req.params.projectId ?? "");
  if (!projectId) return res.status(400).json({ error: "projectId is required" });

  const membership = await prisma.projectMember.findUnique({
    where: { projectId_userId: { projectId, userId: req.user.id } },
    select: { role: true }
  });
  if (!membership) return res.status(403).json({ error: "Forbidden" });

  (req as any).projectRole = membership.role;
  next();
}

export function requireProjectRole(minRole: ProjectRole) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    const role: ProjectRole | undefined = (req as any).projectRole;
    if (!role) return res.status(500).json({ error: "Role not loaded" });

    const ok = minRole === ProjectRole.MEMBER ? true : role === ProjectRole.ADMIN;
    if (!ok) return res.status(403).json({ error: "Forbidden" });
    next();
  };
}

