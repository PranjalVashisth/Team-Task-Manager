import { Router } from "express";
import { z } from "zod";
import { prisma } from "../prisma.js";
import { hashPassword, verifyPassword } from "../auth/password.js";
import { signAuthToken } from "../auth/jwt.js";
import { requireAuth, type AuthedRequest } from "../middleware/auth.js";

export const authRouter = Router();

authRouter.post("/signup", async (req, res) => {
  const body = z
    .object({
      name: z.string().min(1).max(100),
      email: z.string().email().max(200),
      password: z.string().min(8).max(200)
    })
    .parse(req.body);

  const existing = await prisma.user.findUnique({ where: { email: body.email } });
  if (existing) return res.status(409).json({ error: "Email already in use" });

  const user = await prisma.user.create({
    data: {
      name: body.name,
      email: body.email.toLowerCase(),
      passwordHash: await hashPassword(body.password)
    },
    select: { id: true, name: true, email: true }
  });

  const token = signAuthToken({ userId: user.id });
  return res.status(201).json({ token, user });
});

authRouter.post("/login", async (req, res) => {
  const body = z
    .object({
      email: z.string().email().max(200),
      password: z.string().min(1).max(200)
    })
    .parse(req.body);

  const user = await prisma.user.findUnique({ where: { email: body.email.toLowerCase() } });
  if (!user) return res.status(401).json({ error: "Invalid credentials" });

  const ok = await verifyPassword(body.password, user.passwordHash);
  if (!ok) return res.status(401).json({ error: "Invalid credentials" });

  const token = signAuthToken({ userId: user.id });
  return res.json({ token, user: { id: user.id, name: user.name, email: user.email } });
});

authRouter.get("/me", requireAuth, async (req, res) => {
  const user = (req as AuthedRequest).user;
  return res.json({ user });
});

