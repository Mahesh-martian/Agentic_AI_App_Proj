import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { dealQualityRouter } from "./routes.js";

describe("deal quality PoC routes", () => {
  it("runs pipeline with heuristic scorer", async () => {
    const app = express();
    app.use(express.json());
    app.use("/v1/deal-quality", dealQualityRouter);
    const response = await request(app)
      .post("/v1/deal-quality/poc/run")
      .send({ provider: "heuristic", limit: 2 });

    expect(response.status).toBe(200);
    expect(response.body.provider).toBe("heuristic");
    expect(response.body.evaluated_count).toBe(2);
    expect(response.body.results[0].evaluation).toMatchObject({
      status: expect.stringMatching(/pass|warn|fail/),
      score: expect.any(Number),
      confidence: expect.any(Number),
      summary: expect.any(String),
    });
    expect(response.body.results[0].evaluation.reason_codes.length).toBeGreaterThan(0);
  });
});

