import { NodeSDK } from "@opentelemetry/sdk-node";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";
import { getNodeAutoInstrumentations } from "@opentelemetry/auto-instrumentations-node";
import { env } from "./env.js";

let sdk: NodeSDK | null = null;

export function startTracing() {
  if (!env.OTEL_ENABLED || sdk) {
    return;
  }

  sdk = new NodeSDK({
    serviceName: env.OTEL_SERVICE_NAME,
    traceExporter: new OTLPTraceExporter({ url: env.OTEL_EXPORTER_OTLP_ENDPOINT }),
    instrumentations: [getNodeAutoInstrumentations()],
  });

  sdk.start();
}

export async function stopTracing() {
  if (!sdk) {
    return;
  }
  await sdk.shutdown();
  sdk = null;
}
