import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../../apps/api/src/app";

describe("health endpoints", () => {
  it("returns live ok", async () => {
    const app = createApp();
    const response = await request(app).get("/v1/health/live");
    expect(response.status).toBe(200);
    expect(response.body.status).toBe("ok");
  });
});
