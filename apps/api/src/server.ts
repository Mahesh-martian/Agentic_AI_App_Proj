import { env } from "./core/env.js";
import { logger } from "./core/logger.js";
import { createApp } from "./app.js";
import { startTracing, stopTracing } from "./core/tracing.js";

startTracing();
const app = createApp();

const server = app.listen(env.PORT, () => {
  logger.info({ port: env.PORT }, "API server listening");
});

async function shutdown(signal: string) {
  logger.info({ signal }, "Shutting down API server");
  server.close(async () => {
    await stopTracing();
    process.exit(0);
  });
}

process.on("SIGINT", () => {
  void shutdown("SIGINT");
});

process.on("SIGTERM", () => {
  void shutdown("SIGTERM");
});
