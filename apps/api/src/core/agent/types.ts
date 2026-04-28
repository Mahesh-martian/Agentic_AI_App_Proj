export type AgentRole = "planner" | "executor" | "critic";
export type UserRole = "admin" | "operator" | "user";
export type PlannerMode = "deterministic" | "llm";

export type UserClaims = {
  userId: string;
  tenantId: string;
  role: UserRole;
  scopes: string[];
};

export type ToolPolicyOverride = Partial<ToolPolicy>;

export type TenantPolicy = {
  roleScopes?: Partial<Record<UserRole, string[]>>;
  tools?: Record<string, ToolPolicyOverride>;
};

export type TenantPolicyDocument = {
  version: number;
  tenants: Record<string, TenantPolicy>;
};

export type PlanStep = {
  id: string;
  objective: string;
  toolName: string;
  input: string;
};

export type AgentPlan = {
  goal: string;
  steps: PlanStep[];
};

export type ToolPolicy = {
  sensitive: boolean;
  requiresApproval: boolean;
  allowedRoles: UserRole[];
  requiredScopes: string[];
};

export type ToolExecutionResult = {
  ok: boolean;
  output: string;
};

export type AgentRunStatus = "completed" | "awaiting_approval" | "failed";

export type AgentRunResult = {
  status: AgentRunStatus;
  finalOutput?: string;
  critique?: string;
  approvalId?: string;
  pendingStep?: PlanStep;
};

export type ApprovalDecision = "approved" | "rejected";

export type PendingApproval = {
  approvalId: string;
  userId: string;
  step: PlanStep;
  createdAt: string;
  decision: ApprovalDecision | "pending";
};

export type RetrievedMemory = {
  episodic: string[];
  semantic: string[];
  vector: string[];
};
