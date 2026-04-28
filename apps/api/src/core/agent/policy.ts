import type { TenantPolicy, ToolPolicy, UserClaims } from "./types.js";

export function resolveEffectiveToolPolicy(toolName: string, policy: ToolPolicy, tenantPolicy: TenantPolicy): ToolPolicy {
  const override = tenantPolicy.tools?.[toolName];
  if (!override) {
    return policy;
  }

  return {
    sensitive: override.sensitive ?? policy.sensitive,
    requiresApproval: override.requiresApproval ?? policy.requiresApproval,
    allowedRoles: override.allowedRoles ?? policy.allowedRoles,
    requiredScopes: override.requiredScopes ?? policy.requiredScopes,
  };
}

export function authorizeTool(toolName: string, policy: ToolPolicy, claims: UserClaims, tenantPolicy: TenantPolicy) {
  const effectivePolicy = resolveEffectiveToolPolicy(toolName, policy, tenantPolicy);

  const roleAllowed = effectivePolicy.allowedRoles.includes(claims.role);
  if (!roleAllowed) {
    return { allowed: false, reason: `Role ${claims.role} is not allowed` };
  }

  const missingScopes = effectivePolicy.requiredScopes.filter((scope) => !claims.scopes.includes(scope));
  if (missingScopes.length > 0) {
    return { allowed: false, reason: `Missing scopes: ${missingScopes.join(", ")}` };
  }

  return { allowed: true, reason: "allowed" };
}
