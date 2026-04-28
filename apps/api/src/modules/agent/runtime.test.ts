import { describe, expect, it } from "vitest";
import { AgentRuntime } from "../../core/agent/runtime";
import { InMemoryApprovalStore, InMemoryMemoryStore } from "../../core/agent/stores";
import { InMemoryTenantPolicyStore } from "../../core/agent/tenantPolicy";
import { createDefaultToolRegistry } from "../../core/agent/toolRegistry";

const userClaims = {
  userId: "user-1",
  tenantId: "default",
  role: "user" as const,
  scopes: ["agent:run", "tool:knowledge_lookup"],
};

const operatorClaims = {
  userId: "user-1",
  tenantId: "default",
  role: "operator" as const,
  scopes: ["agent:run", "tool:knowledge_lookup", "tool:send_email"],
};

describe("agent runtime", () => {
  it("runs non-sensitive goals without approval", async () => {
    const runtime = AgentRuntime.withDefaults(new InMemoryApprovalStore(), new InMemoryMemoryStore());
    const result = await runtime.run("summarize support policy", userClaims);

    expect(result.status).toBe("completed");
    expect(result.finalOutput).toContain("Knowledge lookup summary");
    expect(result.critique).toMatch(/Critic:/);
  });

  it("requires approval for sensitive actions and resumes after approval", async () => {
    const approvalStore = new InMemoryApprovalStore();
    const runtime = AgentRuntime.withDefaults(approvalStore, new InMemoryMemoryStore());

    const first = await runtime.run("send email to customer with incident update", operatorClaims);
    expect(first.status).toBe("awaiting_approval");
    expect(first.approvalId).toBeTruthy();

    await runtime.setApprovalDecision(first.approvalId!, "approved", "user-1");
    const resumed = await runtime.resumeApproval(first.approvalId!, operatorClaims);

    expect(resumed.status).toBe("completed");
    expect(resumed.finalOutput).toContain("Email queued");
  });

  it("denies sensitive tools when role or scopes do not match policy", async () => {
    const runtime = AgentRuntime.withDefaults(new InMemoryApprovalStore(), new InMemoryMemoryStore());
    const result = await runtime.run("send email to customer", userClaims);

    expect(result.status).toBe("failed");
    expect(result.finalOutput).toMatch(/Policy denied tool access/);
  });

  it("enforces tenant-specific policy overrides from configuration", async () => {
    const runtime = new AgentRuntime(
      createDefaultToolRegistry(),
      new InMemoryApprovalStore(),
      new InMemoryMemoryStore(),
      new InMemoryTenantPolicyStore({
        default: {
          roleScopes: {
            operator: ["agent:run", "tool:knowledge_lookup", "tool:send_email"],
          },
        },
        "acme.com": {
          roleScopes: {
            operator: ["agent:run", "tool:knowledge_lookup", "tool:send_email"],
          },
          tools: {
            send_email: {
              allowedRoles: ["admin"],
            },
          },
        },
      }),
    );

    const result = await runtime.run("send email to customer", {
      ...operatorClaims,
      tenantId: "acme.com",
    });

    expect(result.status).toBe("failed");
    expect(result.finalOutput).toMatch(/Role operator is not allowed/);
  });
});
