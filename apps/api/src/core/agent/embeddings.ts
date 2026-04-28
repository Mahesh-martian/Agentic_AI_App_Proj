function toVector(text: string, dim = 16): number[] {
  const vector = Array.from({ length: dim }, () => 0);
  for (let i = 0; i < text.length; i += 1) {
    vector[i % dim] += text.charCodeAt(i) / 255;
  }
  const norm = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0)) || 1;
  return vector.map((value) => value / norm);
}

function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i += 1) {
    dot += a[i] * b[i];
  }
  return dot;
}

export function vectorize(text: string): number[] {
  return toVector(text);
}

export function rankBySimilarity(query: string, candidates: Array<{ text: string; vector: number[] }>, topK = 3) {
  const queryVector = toVector(query);
  return [...candidates]
    .map((candidate) => ({
      text: candidate.text,
      score: cosineSimilarity(queryVector, candidate.vector),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, topK)
    .map((entry) => entry.text);
}
