import { AgentRuntime } from "../../core/agent/runtime";
import { InMemoryApprovalStore, InMemoryMemoryStore } from "../../core/agent/stores";

type EvalCase = {
  name: string;
  goal: string;
  expectedStatus: "completed" | "awaiting_approval";
};

const cases: EvalCase[] = [
  {
    name: "Knowledge query",
    goal: "summarize our escalation policy",
    expectedStatus: "completed",
  },
  {
    name: "Sensitive action",
    goal: "send email to customer about outage",
    expectedStatus: "awaiting_approval",
  },
];

async function run() {
  const runtime = AgentRuntime.withDefaults(new InMemoryApprovalStore(), new InMemoryMemoryStore());
  const claims = {
    userId: "eval-user",
    tenantId: "default",
    role: "operator" as const,
    scopes: ["agent:run", "tool:knowledge_lookup", "tool:send_email"],
  };
  const results: Array<{ name: string; ok: boolean; status: string }> = [];

  for (const testCase of cases) {
    const output = await runtime.run(testCase.goal, claims);
    const ok = output.status === testCase.expectedStatus;
    results.push({ name: testCase.name, ok, status: output.status });
  }

  const passCount = results.filter((result) => result.ok).length;
  const score = passCount / results.length;

  console.log(JSON.stringify({ score, results }, null, 2));
  if (score < 1) {
    process.exitCode = 1;
  }
}

void run();
