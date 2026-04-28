import { promises as fs } from "node:fs";
import YAML from "yaml";
import { z } from "zod";
import { env } from "../env.js";
import type { TenantPolicy, TenantPolicyDocument, UserRole } from "./types.js";

const userRoleSchema = z.enum(["admin", "operator", "user"]);

const toolOverrideSchema = z.object({
  sensitive: z.boolean().optional(),
  requiresApproval: z.boolean().optional(),
  allowedRoles: z.array(userRoleSchema).optional(),
  requiredScopes: z.array(z.string()).optional(),
});

const roleScopesSchema = z
  .object({
    admin: z.array(z.string()).optional(),
    operator: z.array(z.string()).optional(),
    user: z.array(z.string()).optional(),
  })
  .optional();

const tenantPolicySchema = z.object({
  roleScopes: roleScopesSchema,
  tools: z.record(z.string(), toolOverrideSchema).optional(),
});

const policyDocumentSchema = z.object({
  version: z.number(),
  tenants: z.record(z.string(), tenantPolicySchema),
});

export interface TenantPolicyStore {
  getTenantPolicy(tenantId: string): Promise<TenantPolicy>;
}

export class InMemoryTenantPolicyStore implements TenantPolicyStore {
  constructor(private readonly tenants: Record<string, TenantPolicy>) {}

  async getTenantPolicy(tenantId: string): Promise<TenantPolicy> {
    return this.tenants[tenantId] ?? this.tenants.default ?? {};
  }
}

export class FileTenantPolicyStore implements TenantPolicyStore {
  private cached: TenantPolicyDocument | null = null;
  private loadedAt = 0;

  constructor(private readonly filePaths: string[], private readonly refreshMs = 5000) {}

  async getTenantPolicy(tenantId: string): Promise<TenantPolicy> {
    const doc = await this.load();
    return doc.tenants[tenantId] ?? doc.tenants.default ?? {};
  }

  private async load(): Promise<TenantPolicyDocument> {
    const now = Date.now();
    if (this.cached && now - this.loadedAt < this.refreshMs) {
      return this.cached;
    }

    const path = await this.resolvePath();
    const raw = await fs.readFile(path, "utf8");
    const parsed = YAML.parse(raw);
    const doc = policyDocumentSchema.parse(parsed) as TenantPolicyDocument;
    this.cached = doc;
    this.loadedAt = now;
    return doc;
  }

  private async resolvePath(): Promise<string> {
    for (const candidate of this.filePaths) {
      try {
        await fs.access(candidate);
        return candidate;
      } catch {
        // Try next path candidate.
      }
    }

    throw new Error(`Tenant policy file not found. Tried: ${this.filePaths.join(", ")}`);
  }
}

export function createDefaultTenantPolicyStore() {
  const configured = env.TENANT_POLICY_FILE.replace(/\\/g, "/");
  const candidates = new Set<string>([configured]);

  if (configured.startsWith("./apps/api/")) {
    candidates.add(`./${configured.replace("./apps/api/", "")}`);
  } else {
    candidates.add(`./apps/api/${configured.replace(/^\.\//, "")}`);
  }

  return new FileTenantPolicyStore([...candidates]);
}

export function getRoleScopes(policy: TenantPolicy, role: UserRole): string[] {
  return policy.roleScopes?.[role] ?? [];
}
