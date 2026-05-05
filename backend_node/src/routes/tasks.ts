import { Router } from "express";
import { z } from "zod";
import { prisma } from "../prisma.js";
import { requireAuth, type AuthedRequest } from "../middleware/auth.js";
import { requireProjectMember } from "../middleware/rbac.js";
import { ProjectRole, TaskStatus } from "@prisma/client";

export const tasksRouter = Router({ mergeParams: true });

tasksRouter.use(requireAuth);
tasksRouter.use(requireProjectMember);

tasksRouter.get("/", async (req, res) => {
  const projectId = String(req.params.projectId);
  const status = req.query.status ? z.nativeEnum(TaskStatus).parse(req.query.status) : undefined;
  const assignedToId = req.query.assignedToId ? z.string().uuid().parse(req.query.assignedToId) : undefined;
  const overdue = req.query.overdue ? z.enum(["true", "false"]).parse(String(req.query.overdue)) === "true" : undefined;

  const now = new Date();
  const tasks = await prisma.task.findMany({
    where: {
      projectId,
      status,
      assignedToId,
      ...(overdue === true
        ? { dueDate: { lt: now }, status: { not: TaskStatus.DONE } }
        : overdue === false
          ? {}
          : {})
    },
    orderBy: [{ status: "asc" }, { dueDate: "asc" }, { createdAt: "desc" }],
    select: {
      id: true,
      title: true,
      description: true,
      status: true,
      dueDate: true,
      createdAt: true,
      updatedAt: true,
      createdBy: { select: { id: true, name: true, email: true } },
      assignedTo: { select: { id: true, name: true, email: true } }
    }
  });
  return res.json({ tasks });
});

tasksRouter.post("/", async (req, res) => {
  const user = (req as AuthedRequest).user;
  const projectId = String(req.params.projectId);
  const myRole: ProjectRole = (req as any).projectRole;

  const body = z
    .object({
      title: z.string().min(1).max(200),
      description: z.string().max(2000).optional(),
      dueDate: z.string().datetime().optional(),
      assignedToId: z.string().uuid().optional()
    })
    .parse(req.body);

  if (body.assignedToId && myRole !== ProjectRole.ADMIN && body.assignedToId !== user.id) {
    return res.status(403).json({ error: "Only admins can assign tasks to other users" });
  }

  if (body.assignedToId) {
    const member = await prisma.projectMember.findUnique({
      where: { projectId_userId: { projectId, userId: body.assignedToId } }
    });
    if (!member) return res.status(400).json({ error: "Assignee must be a project member" });
  }

  const task = await prisma.task.create({
    data: {
      projectId,
      title: body.title,
      description: body.description,
      dueDate: body.dueDate ? new Date(body.dueDate) : undefined,
      createdById: user.id,
      assignedToId: body.assignedToId
    },
    select: {
      id: true,
      title: true,
      description: true,
      status: true,
      dueDate: true,
      createdAt: true,
      updatedAt: true,
      createdBy: { select: { id: true, name: true, email: true } },
      assignedTo: { select: { id: true, name: true, email: true } }
    }
  });

  return res.status(201).json({ task });
});

tasksRouter.patch("/:taskId", async (req, res) => {
  const user = (req as AuthedRequest).user;
  const projectId = String(req.params.projectId);
  const taskId = String(req.params.taskId);
  const myRole: ProjectRole = (req as any).projectRole;

  const body = z
    .object({
      title: z.string().min(1).max(200).optional(),
      description: z.string().max(2000).nullable().optional(),
      status: z.nativeEnum(TaskStatus).optional(),
      dueDate: z.string().datetime().nullable().optional(),
      assignedToId: z.string().uuid().nullable().optional()
    })
    .parse(req.body);

  const existing = await prisma.task.findUnique({
    where: { id: taskId },
    select: { id: true, projectId: true, assignedToId: true, createdById: true }
  });
  if (!existing || existing.projectId !== projectId) return res.status(404).json({ error: "Task not found" });

  const isOwner = existing.createdById === user.id;
  const isAssignee = existing.assignedToId === user.id;

  if (myRole !== ProjectRole.ADMIN) {
    const onlyStatusUpdate =
      Object.keys(body).every((k) => k === "status") ||
      Object.keys(body).every((k) => k === "status" || k === "dueDate") ||
      Object.keys(body).every((k) => k === "status" || k === "description");

    if (!onlyStatusUpdate || (!isOwner && !isAssignee)) {
      return res.status(403).json({ error: "Forbidden" });
    }
  }

  if (body.assignedToId !== undefined) {
    if (myRole !== ProjectRole.ADMIN && body.assignedToId !== user.id && body.assignedToId !== null) {
      return res.status(403).json({ error: "Only admins can reassign tasks to others" });
    }
    if (body.assignedToId) {
      const member = await prisma.projectMember.findUnique({
        where: { projectId_userId: { projectId, userId: body.assignedToId } }
      });
      if (!member) return res.status(400).json({ error: "Assignee must be a project member" });
    }
  }

  const task = await prisma.task.update({
    where: { id: taskId },
    data: {
      title: body.title,
      description: body.description === null ? null : body.description,
      status: body.status,
      dueDate: body.dueDate === null ? null : body.dueDate ? new Date(body.dueDate) : undefined,
      assignedToId: body.assignedToId === null ? null : body.assignedToId
    },
    select: {
      id: true,
      title: true,
      description: true,
      status: true,
      dueDate: true,
      createdAt: true,
      updatedAt: true,
      createdBy: { select: { id: true, name: true, email: true } },
      assignedTo: { select: { id: true, name: true, email: true } }
    }
  });

  return res.json({ task });
});

tasksRouter.delete("/:taskId", async (req, res) => {
  const user = (req as AuthedRequest).user;
  const projectId = String(req.params.projectId);
  const taskId = String(req.params.taskId);
  const myRole: ProjectRole = (req as any).projectRole;

  const existing = await prisma.task.findUnique({
    where: { id: taskId },
    select: { id: true, projectId: true, createdById: true }
  });
  if (!existing || existing.projectId !== projectId) return res.status(404).json({ error: "Task not found" });

  if (myRole !== ProjectRole.ADMIN && existing.createdById !== user.id) {
    return res.status(403).json({ error: "Forbidden" });
  }

  await prisma.task.delete({ where: { id: taskId } });
  return res.status(204).send();
});

