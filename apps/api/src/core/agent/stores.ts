import { randomUUID } from "node:crypto";
import type Redis from "ioredis";
import { rankBySimilarity, vectorize } from "./embeddings.js";
import type { ApprovalDecision, PendingApproval, RetrievedMemory } from "./types.js";

export interface ApprovalStore {
  create(userId: string, stepJson: string): Promise<string>;
  get(approvalId: string): Promise<PendingApproval | null>;
  decide(approvalId: string, decision: ApprovalDecision): Promise<PendingApproval | null>;
}

export interface MemoryStore {
  remember(userId: string, text: string): Promise<void>;
  recall(userId: string, query: string): Promise<RetrievedMemory>;
}

type VectorEntry = { text: string; vector: number[] };

export class InMemoryApprovalStore implements ApprovalStore {
  private readonly map = new Map<string, PendingApproval>();

  async create(userId: string, stepJson: string): Promise<string> {
    const approvalId = randomUUID();
    this.map.set(approvalId, {
      approvalId,
      userId,
      step: JSON.parse(stepJson),
      createdAt: new Date().toISOString(),
      decision: "pending",
    });
    return approvalId;
  }

  async get(approvalId: string): Promise<PendingApproval | null> {
    return this.map.get(approvalId) ?? null;
  }

  async decide(approvalId: string, decision: ApprovalDecision): Promise<PendingApproval | null> {
    const current = this.map.get(approvalId);
    if (!current) {
      return null;
    }
    const updated = { ...current, decision };
    this.map.set(approvalId, updated);
    return updated;
  }
}

export class RedisApprovalStore implements ApprovalStore {
  constructor(private readonly redis: Redis) {}

  async create(userId: string, stepJson: string): Promise<string> {
    const approvalId = randomUUID();
    const key = `agent:approval:${approvalId}`;
    await this.redis.hset(key, {
      approvalId,
      userId,
      stepJson,
      createdAt: new Date().toISOString(),
      decision: "pending",
    });
    await this.redis.expire(key, 60 * 60);
    return approvalId;
  }

  async get(approvalId: string): Promise<PendingApproval | null> {
    const key = `agent:approval:${approvalId}`;
    const data = await this.redis.hgetall(key);
    if (!data.approvalId) {
      return null;
    }
    return {
      approvalId: data.approvalId,
      userId: data.userId,
      step: JSON.parse(data.stepJson),
      createdAt: data.createdAt,
      decision: (data.decision ?? "pending") as PendingApproval["decision"],
    };
  }

  async decide(approvalId: string, decision: ApprovalDecision): Promise<PendingApproval | null> {
    const key = `agent:approval:${approvalId}`;
    const exists = await this.redis.exists(key);
    if (!exists) {
      return null;
    }
    await this.redis.hset(key, { decision });
    return this.get(approvalId);
  }
}

export class InMemoryMemoryStore implements MemoryStore {
  private readonly episodic = new Map<string, string[]>();
  private readonly semantic = new Map<string, Set<string>>();
  private readonly vectors = new Map<string, VectorEntry[]>();

  async remember(userId: string, text: string): Promise<void> {
    const items = this.episodic.get(userId) ?? [];
    items.push(text);
    this.episodic.set(userId, items.slice(-50));

    const tags = this.semantic.get(userId) ?? new Set<string>();
    for (const token of text.toLowerCase().split(/\W+/).filter((value) => value.length > 3)) {
      tags.add(token);
    }
    this.semantic.set(userId, tags);

    const vectors = this.vectors.get(userId) ?? [];
    vectors.push({ text, vector: vectorize(text) });
    this.vectors.set(userId, vectors.slice(-100));
  }

  async recall(userId: string, query: string): Promise<RetrievedMemory> {
    const episodic = (this.episodic.get(userId) ?? []).slice(-5);
    const semantic = [...(this.semantic.get(userId) ?? new Set<string>())]
      .filter((token) => query.toLowerCase().includes(token) || token.includes(query.toLowerCase()))
      .slice(0, 10);
    const vector = rankBySimilarity(query, this.vectors.get(userId) ?? [], 3);
    return { episodic, semantic, vector };
  }
}

export class RedisMemoryStore implements MemoryStore {
  constructor(private readonly redis: Redis) {}

  async remember(userId: string, text: string): Promise<void> {
    const episodicKey = `agent:memory:${userId}:episodic`;
    await this.redis.lpush(episodicKey, text);
    await this.redis.ltrim(episodicKey, 0, 49);

    const semanticKey = `agent:memory:${userId}:semantic`;
    const tokens = text.toLowerCase().split(/\W+/).filter((value) => value.length > 3);
    if (tokens.length > 0) {
      await this.redis.sadd(semanticKey, ...tokens);
      await this.redis.expire(semanticKey, 60 * 60 * 24 * 30);
    }

    const vectorKey = `agent:memory:${userId}:vectors`;
    const entry = JSON.stringify({ text, vector: vectorize(text) });
    await this.redis.lpush(vectorKey, entry);
    await this.redis.ltrim(vectorKey, 0, 99);
  }

  async recall(userId: string, query: string): Promise<RetrievedMemory> {
    const episodicKey = `agent:memory:${userId}:episodic`;
    const semanticKey = `agent:memory:${userId}:semantic`;
    const vectorKey = `agent:memory:${userId}:vectors`;

    const [episodicRaw, semanticRaw, vectorRaw] = await Promise.all([
      this.redis.lrange(episodicKey, 0, 4),
      this.redis.smembers(semanticKey),
      this.redis.lrange(vectorKey, 0, 50),
    ]);

    const vectorEntries = vectorRaw.map((raw) => JSON.parse(raw) as VectorEntry);
    const semantic = semanticRaw
      .filter((token) => query.toLowerCase().includes(token) || token.includes(query.toLowerCase()))
      .slice(0, 10);

    return {
      episodic: episodicRaw,
      semantic,
      vector: rankBySimilarity(query, vectorEntries, 3),
    };
  }
}
