import { Router } from "express";
import { z } from "zod";
import { prisma } from "../prisma.js";
import { requireAuth, type AuthedRequest } from "../middleware/auth.js";
import { requireProjectMember, requireProjectRole } from "../middleware/rbac.js";
import { ProjectRole } from "@prisma/client";

export const projectsRouter = Router();

projectsRouter.use(requireAuth);

projectsRouter.get("/", async (req, res) => {
  const user = (req as AuthedRequest).user;
  const projects = await prisma.project.findMany({
    where: { members: { some: { userId: user.id } } },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      name: true,
      description: true,
      createdAt: true,
      updatedAt: true,
      members: { where: { userId: user.id }, select: { role: true } },
      _count: { select: { tasks: true, members: true } }
    }
  });

  return res.json({
    projects: projects.map((p) => ({
      ...p,
      myRole: p.members[0]?.role ?? ProjectRole.MEMBER
    }))
  });
});

projectsRouter.post("/", async (req, res) => {
  const user = (req as AuthedRequest).user;
  const body = z
    .object({
      name: z.string().min(1).max(120),
      description: z.string().max(500).optional()
    })
    .parse(req.body);

  const project = await prisma.project.create({
    data: {
      name: body.name,
      description: body.description,
      createdById: user.id,
      members: { create: { userId: user.id, role: ProjectRole.ADMIN } }
    },
    select: { id: true, name: true, description: true, createdAt: true, updatedAt: true }
  });

  return res.status(201).json({ project });
});

projectsRouter.get("/:projectId", requireProjectMember, async (req, res) => {
  const projectId = String(req.params.projectId);
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { id: true, name: true, description: true, createdAt: true, updatedAt: true }
  });
  if (!project) return res.status(404).json({ error: "Project not found" });
  return res.json({ project, myRole: (req as any).projectRole });
});

projectsRouter.patch("/:projectId", requireProjectMember, requireProjectRole(ProjectRole.ADMIN), async (req, res) => {
  const projectId = String(req.params.projectId);
  const body = z
    .object({
      name: z.string().min(1).max(120).optional(),
      description: z.string().max(500).nullable().optional()
    })
    .parse(req.body);

  const project = await prisma.project.update({
    where: { id: projectId },
    data: { ...body },
    select: { id: true, name: true, description: true, createdAt: true, updatedAt: true }
  });
  return res.json({ project });
});

projectsRouter.delete("/:projectId", requireProjectMember, requireProjectRole(ProjectRole.ADMIN), async (req, res) => {
  const projectId = String(req.params.projectId);
  await prisma.project.delete({ where: { id: projectId } });
  return res.status(204).send();
});

projectsRouter.get("/:projectId/members", requireProjectMember, async (req, res) => {
  const projectId = String(req.params.projectId);
  const members = await prisma.projectMember.findMany({
    where: { projectId },
    orderBy: [{ role: "asc" }, { createdAt: "asc" }],
    select: {
      role: true,
      user: { select: { id: true, name: true, email: true } }
    }
  });
  return res.json({ members });
});

projectsRouter.post(
  "/:projectId/members",
  requireProjectMember,
  requireProjectRole(ProjectRole.ADMIN),
  async (req, res) => {
    const projectId = String(req.params.projectId);
    const body = z
      .object({
        email: z.string().email().max(200),
        role: z.nativeEnum(ProjectRole).optional()
      })
      .parse(req.body);

    const userToAdd = await prisma.user.findUnique({ where: { email: body.email.toLowerCase() } });
    if (!userToAdd) return res.status(404).json({ error: "User not found. Ask them to sign up first." });

    const existing = await prisma.projectMember.findUnique({
      where: { projectId_userId: { projectId, userId: userToAdd.id } }
    });
    if (existing) return res.status(409).json({ error: "User is already a member" });

    const member = await prisma.projectMember.create({
      data: { projectId, userId: userToAdd.id, role: body.role ?? ProjectRole.MEMBER },
      select: { role: true, user: { select: { id: true, name: true, email: true } } }
    });
    return res.status(201).json({ member });
  }
);

projectsRouter.delete(
  "/:projectId/members/:userId",
  requireProjectMember,
  requireProjectRole(ProjectRole.ADMIN),
  async (req, res) => {
    const projectId = String(req.params.projectId);
    const userId = String(req.params.userId);

    const admins = await prisma.projectMember.count({ where: { projectId, role: ProjectRole.ADMIN } });
    const target = await prisma.projectMember.findUnique({
      where: { projectId_userId: { projectId, userId } }
    });
    if (!target) return res.status(404).json({ error: "Member not found" });
    if (target.role === ProjectRole.ADMIN && admins <= 1) {
      return res.status(400).json({ error: "Project must have at least one admin" });
    }

    await prisma.projectMember.delete({ where: { projectId_userId: { projectId, userId } } });
    return res.status(204).send();
  }
);

