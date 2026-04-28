import type { ToolExecutionResult, ToolPolicy } from "./types.js";

export type ToolContext = {
  userId: string;
  role: "admin" | "operator" | "user";
  scopes: string[];
};

export type ToolDefinition = {
  name: string;
  description: string;
  policy: ToolPolicy;
  execute: (input: string, context: ToolContext) => Promise<ToolExecutionResult>;
};

export class ToolRegistry {
  private readonly tools = new Map<string, ToolDefinition>();

  register(tool: ToolDefinition) {
    this.tools.set(tool.name, tool);
  }

  get(name: string) {
    return this.tools.get(name);
  }

  list() {
    return [...this.tools.values()].map((tool) => ({
      name: tool.name,
      description: tool.description,
      policy: tool.policy,
    }));
  }
}

export function createDefaultToolRegistry() {
  const registry = new ToolRegistry();

  registry.register({
    name: "knowledge_lookup",
    description: "Lookup internal knowledge and summarize findings",
    policy: {
      sensitive: false,
      requiresApproval: false,
      allowedRoles: ["admin", "operator", "user"],
      requiredScopes: ["tool:knowledge_lookup"],
    },
    execute: async (input) => ({
      ok: true,
      output: `Knowledge lookup summary for: ${input}`,
    }),
  });

  registry.register({
    name: "send_email",
    description: "Send an email to a customer or operator",
    policy: {
      sensitive: true,
      requiresApproval: true,
      allowedRoles: ["admin", "operator"],
      requiredScopes: ["tool:send_email"],
    },
    execute: async (input, context) => ({
      ok: true,
      output: `Email queued for user ${context.userId}: ${input}`,
    }),
  });

  registry.register({
    name: "database_write",
    description: "Write an operational record to database",
    policy: {
      sensitive: true,
      requiresApproval: true,
      allowedRoles: ["admin"],
      requiredScopes: ["tool:database_write"],
    },
    execute: async (input, context) => ({
      ok: true,
      output: `Database write accepted for user ${context.userId}: ${input}`,
    }),
  });

  return registry;
}
