import { randomUUID } from "node:crypto";
import { env } from "../env.js";
import { authorizeTool, resolveEffectiveToolPolicy } from "./policy.js";
import { critiqueWithLlm, executeKnowledgeWithLlm, planWithLlm } from "./llm.js";
import type { ApprovalStore, MemoryStore } from "./stores.js";
import { createDefaultTenantPolicyStore, getRoleScopes, type TenantPolicyStore } from "./tenantPolicy.js";
import { createDefaultToolRegistry, ToolRegistry } from "./toolRegistry.js";
import type { AgentPlan, AgentRunResult, PendingApproval, PlanStep, UserClaims } from "./types.js";

function chooseTool(goal: string): string {
  const normalized = goal.toLowerCase();
  if (normalized.includes("email") || normalized.includes("notify")) {
    return "send_email";
  }
  if (normalized.includes("write") || normalized.includes("update record") || normalized.includes("save")) {
    return "database_write";
  }
  return "knowledge_lookup";
}

export class AgentRuntime {
  constructor(
    private readonly registry: ToolRegistry,
    private readonly approvalStore: ApprovalStore,
    private readonly memoryStore: MemoryStore,
    private readonly tenantPolicyStore: TenantPolicyStore,
  ) {}

  static withDefaults(approvalStore: ApprovalStore, memoryStore: MemoryStore) {
    return new AgentRuntime(createDefaultToolRegistry(), approvalStore, memoryStore, createDefaultTenantPolicyStore());
  }

  async listTools(claims?: UserClaims) {
    const tools = this.registry.list();
    if (!claims) {
      return tools;
    }

    const tenantPolicy = await this.tenantPolicyStore.getTenantPolicy(claims.tenantId);
    const roleScopes = getRoleScopes(tenantPolicy, claims.role);
    const mergedClaims: UserClaims = {
      ...claims,
      scopes: Array.from(new Set([...claims.scopes, ...roleScopes])),
    };

    return tools.filter((tool) => authorizeTool(tool.name, tool.policy, mergedClaims, tenantPolicy).allowed);
  }

  getApproval(approvalId: string) {
    return this.approvalStore.get(approvalId);
  }

  buildPlan(goal: string, memoryHint: string): AgentPlan {
    const toolName = chooseTool(goal);
    return {
      goal,
      steps: [
        {
          id: randomUUID(),
          objective: `Handle user goal with available tools. Memory: ${memoryHint}`,
          toolName,
          input: goal,
        },
      ],
    };
  }

  async run(goal: string, claims: UserClaims): Promise<AgentRunResult> {
    const tenantPolicy = await this.tenantPolicyStore.getTenantPolicy(claims.tenantId);
    const roleScopes = getRoleScopes(tenantPolicy, claims.role);
    const mergedClaims: UserClaims = {
      ...claims,
      scopes: Array.from(new Set([...claims.scopes, ...roleScopes])),
    };

    const memory = await this.memoryStore.recall(mergedClaims.userId, goal);
    const memoryHint = [...memory.episodic, ...memory.semantic, ...memory.vector].slice(0, 5).join(" | ");

    const plan = await this.buildPlanByMode(goal, memoryHint, mergedClaims, tenantPolicy);
    const execution = await this.executePlan(plan, mergedClaims, tenantPolicy);

    if (execution.status === "completed" && execution.finalOutput) {
      const critique = await this.critiqueByMode(goal, execution.finalOutput);
      await this.memoryStore.remember(mergedClaims.userId, `goal:${goal}`);
      await this.memoryStore.remember(mergedClaims.userId, `result:${execution.finalOutput}`);
      return { ...execution, critique };
    }

    return execution;
  }

  async resumeApproval(approvalId: string, claims: UserClaims): Promise<AgentRunResult> {
    const tenantPolicy = await this.tenantPolicyStore.getTenantPolicy(claims.tenantId);
    const roleScopes = getRoleScopes(tenantPolicy, claims.role);
    const mergedClaims: UserClaims = {
      ...claims,
      scopes: Array.from(new Set([...claims.scopes, ...roleScopes])),
    };

    const approval = await this.approvalStore.get(approvalId);
    if (!approval || approval.userId !== mergedClaims.userId) {
      return { status: "failed", finalOutput: "Approval request not found" };
    }

    if (approval.decision === "rejected") {
      return { status: "failed", finalOutput: "Approval was rejected" };
    }

    if (approval.decision !== "approved") {
      return { status: "awaiting_approval", approvalId, pendingStep: approval.step };
    }

    return this.executeStep(approval.step, mergedClaims, tenantPolicy, true);
  }

  async setApprovalDecision(approvalId: string, decision: "approved" | "rejected", userId: string): Promise<PendingApproval | null> {
    const current = await this.approvalStore.get(approvalId);
    if (!current || current.userId !== userId) {
      return null;
    }
    return this.approvalStore.decide(approvalId, decision);
  }

  private critique(goal: string, output: string): string {
    if (output.toLowerCase().includes("failed") || output.length < 5) {
      return `Critic: result quality is low for goal: ${goal}`;
    }
    return `Critic: result appears actionable for goal: ${goal}`;
  }

  private async critiqueByMode(goal: string, output: string): Promise<string> {
    if (env.AGENT_MODE !== "llm") {
      return this.critique(goal, output);
    }

    try {
      return await critiqueWithLlm(goal, output);
    } catch {
      return this.critique(goal, output);
    }
  }

  private async buildPlanByMode(
    goal: string,
    memoryHint: string,
    claims: UserClaims,
    tenantPolicy: Awaited<ReturnType<TenantPolicyStore["getTenantPolicy"]>>,
  ): Promise<AgentPlan> {
    if (env.AGENT_MODE !== "llm") {
      return this.buildPlan(goal, memoryHint);
    }

    const allowedTools = this.registry
      .list()
      .filter((tool) => authorizeTool(tool.name, tool.policy, claims, tenantPolicy).allowed)
      .map((tool) => tool.name);

    try {
      const steps = await planWithLlm(goal, memoryHint, allowedTools);
      return {
        goal,
        steps: steps.map((step) => ({
          id: randomUUID(),
          objective: step.objective,
          toolName: step.toolName,
          input: step.input,
        })),
      };
    } catch {
      return this.buildPlan(goal, memoryHint);
    }
  }

  private async executePlan(
    plan: AgentPlan,
    claims: UserClaims,
    tenantPolicy: Awaited<ReturnType<TenantPolicyStore["getTenantPolicy"]>>,
  ): Promise<AgentRunResult> {
    for (const step of plan.steps) {
      const result = await this.executeStep(step, claims, tenantPolicy, false);
      if (result.status !== "completed") {
        return result;
      }
      return result;
    }

    return { status: "failed", finalOutput: "No plan steps executed" };
  }

  private async executeStep(
    step: PlanStep,
    claims: UserClaims,
    tenantPolicy: Awaited<ReturnType<TenantPolicyStore["getTenantPolicy"]>>,
    skipApproval: boolean,
  ): Promise<AgentRunResult> {
    const tool = this.registry.get(step.toolName);
    if (!tool) {
      return { status: "failed", finalOutput: `Unknown tool: ${step.toolName}` };
    }

    const policyDecision = authorizeTool(tool.name, tool.policy, claims, tenantPolicy);
    if (!policyDecision.allowed) {
      return { status: "failed", finalOutput: `Policy denied tool access: ${policyDecision.reason}` };
    }

    const effectivePolicy = resolveEffectiveToolPolicy(tool.name, tool.policy, tenantPolicy);

    if (effectivePolicy.requiresApproval && !skipApproval) {
      const approvalId = await this.approvalStore.create(claims.userId, JSON.stringify(step));
      return {
        status: "awaiting_approval",
        approvalId,
        pendingStep: step,
      };
    }

    if (env.AGENT_MODE === "llm" && step.toolName === "knowledge_lookup") {
      try {
        const llmOutput = await executeKnowledgeWithLlm(step.input);
        return {
          status: "completed",
          finalOutput: llmOutput || `Knowledge lookup summary for: ${step.input}`,
        };
      } catch {
        // Fall back to deterministic tool execution.
      }
    }

    const out = await tool.execute(step.input, {
      userId: claims.userId,
      role: claims.role,
      scopes: claims.scopes,
    });
    if (!out.ok) {
      return { status: "failed", finalOutput: out.output };
    }

    return {
      status: "completed",
      finalOutput: out.output,
    };
  }
}
