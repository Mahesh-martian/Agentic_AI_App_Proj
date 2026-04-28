import bcrypt from "bcryptjs";
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../core/db.js";
import { signToken } from "../../core/auth.js";
import type { UserRole } from "../../core/agent/types.js";

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(128),
});

export const authRouter = Router();

function deriveTenantId(email: string): string {
  const domain = email.split("@")[1]?.toLowerCase();
  return domain || "default";
}

function deriveClaims(email: string): { tenantId: string; role: UserRole; scopes: string[] } {
  const normalized = email.toLowerCase();
  const tenantId = deriveTenantId(email);
  if (normalized.endsWith("@admin.local")) {
    return {
      tenantId,
      role: "admin",
      scopes: ["agent:run", "tool:knowledge_lookup", "tool:send_email", "tool:database_write"],
    };
  }

  if (normalized.includes("operator")) {
    return {
      tenantId,
      role: "operator",
      scopes: ["agent:run", "tool:knowledge_lookup", "tool:send_email"],
    };
  }

  return {
    tenantId,
    role: "user",
    scopes: ["agent:run", "tool:knowledge_lookup"],
  };
}

authRouter.post("/register", async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const { email, password } = parsed.data;
  const existing = await prisma.user.findUnique({ where: { email } });

  if (existing) {
    return res.status(409).json({ error: "User already exists" });
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const user = await prisma.user.create({
    data: {
      email,
      passwordHash,
    },
  });

  const claims = deriveClaims(user.email);
  const token = signToken({
    id: user.id,
    email: user.email,
    tenantId: claims.tenantId,
    role: claims.role,
    scopes: claims.scopes,
  });
  return res.status(201).json({ token });
});

authRouter.post("/login", async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const { email, password } = parsed.data;
  const user = await prisma.user.findUnique({ where: { email } });

  if (!user) {
    return res.status(401).json({ error: "Invalid credentials" });
  }

  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) {
    return res.status(401).json({ error: "Invalid credentials" });
  }

  const claims = deriveClaims(user.email);
  const token = signToken({
    id: user.id,
    email: user.email,
    tenantId: claims.tenantId,
    role: claims.role,
    scopes: claims.scopes,
  });
  return res.status(200).json({ token });
});
