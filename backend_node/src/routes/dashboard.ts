import { Router } from "express";
import { TaskStatus } from "@prisma/client";
import { requireAuth, type AuthedRequest } from "../middleware/auth.js";
import { prisma } from "../prisma.js";

export const dashboardRouter = Router();

dashboardRouter.use(requireAuth);

dashboardRouter.get("/", async (req, res) => {
  const user = (req as AuthedRequest).user;
  const now = new Date();

  const byStatus = await prisma.task.groupBy({
    by: ["status"],
    where: { assignedToId: user.id },
    _count: { _all: true }
  });

  const overdue = await prisma.task.findMany({
    where: { assignedToId: user.id, dueDate: { lt: now }, status: { not: TaskStatus.DONE } },
    orderBy: [{ dueDate: "asc" }],
    take: 20,
    select: {
      id: true,
      title: true,
      status: true,
      dueDate: true,
      project: { select: { id: true, name: true } }
    }
  });

  const statusCounts = Object.fromEntries(
    Object.values(TaskStatus).map((s) => [s, byStatus.find((x) => x.status === s)?._count._all ?? 0])
  );

  return res.json({ myTasks: { counts: statusCounts }, overdue });
});

