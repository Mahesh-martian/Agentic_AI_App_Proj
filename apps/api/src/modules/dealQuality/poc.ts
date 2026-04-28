import { runDealQualityPipeline } from "./pipeline.js";

function parseArgs(argv: string[]) {
  let provider: "heuristic" | "openai" = "heuristic";
  let limit: number | undefined;
  let model: string | undefined;

  for (const arg of argv) {
    if (arg.startsWith("--provider=")) {
      const value = arg.split("=")[1];
      if (value === "heuristic" || value === "openai") {
        provider = value;
      }
    }
    if (arg.startsWith("--limit=")) {
      const value = Number(arg.split("=")[1]);
      if (Number.isFinite(value) && value > 0) {
        limit = Math.floor(value);
      }
    }
    if (arg.startsWith("--model=")) {
      const value = arg.split("=")[1];
      if (value) {
        model = value;
      }
    }
  }

  return { provider, limit, model };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const run = await runDealQualityPipeline(args);
  process.stdout.write(`${JSON.stringify(run, null, 2)}\n`);
}

void main();

