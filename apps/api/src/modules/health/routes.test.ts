import express from "express";
import request from "supertest";
import { vi } from "vitest";
import { describe, expect, it } from "vitest";

vi.mock("../../core/db", () => ({
  prisma: {
    $queryRaw: vi.fn(),
  },
}));

vi.mock("../../core/redis", () => ({
  redis: {
    ping: vi.fn(),
  },
}));

import { healthRouter } from "./routes";

describe("health endpoints", () => {
  it("returns live ok", async () => {
    const app = express();
    app.use("/v1/health", healthRouter);
    const response = await request(app).get("/v1/health/live");
    expect(response.status).toBe(200);
    expect(response.body.status).toBe("ok");
  });
});
