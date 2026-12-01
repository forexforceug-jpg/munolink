import { backendData } from '../lib/backendData';

export interface RecommendationWeights {
  category: number;
  behavior: number;
  freshness: number;
  rating: number;
  proximity: number;
  verification: number;
  featured: number;
}

export const DEFAULT_RECOMMENDATION_WEIGHTS: RecommendationWeights = {
  category: 20,
  behavior: 20,
  freshness: 15,
  rating: 10,
  proximity: 10,
  verification: 5,
  featured: 20,
};

const CACHE_TTL_MS = 60_000;

let cachedWeights: RecommendationWeights = { ...DEFAULT_RECOMMENDATION_WEIGHTS };
let fetchedAt = 0;

function normalizeWeights(input: unknown): RecommendationWeights {
  const source = input && typeof input === 'object' ? (input as Record<string, unknown>) : {};
  const next = { ...DEFAULT_RECOMMENDATION_WEIGHTS };
  for (const key of Object.keys(next) as (keyof RecommendationWeights)[]) {
    const value = Number(source[key]);
    if (Number.isFinite(value)) {
      next[key] = Math.max(0, Math.min(100, Math.round(value)));
    }
  }
  return next;
}

function parseValue(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

export async function getRecommendationWeights(
  force = false
): Promise<RecommendationWeights> {
  if (!force && Date.now() - fetchedAt < CACHE_TTL_MS) {
    return cachedWeights;
  }

  try {
    const { data, error } = await backendData
      .from('platform_settings')
      .select('value')
      .eq('key', 'recommendation_weights')
      .maybeSingle();

    if (!error && data?.value !== undefined && data?.value !== null) {
      cachedWeights = normalizeWeights(parseValue(data.value));
    }
  } catch {
    // Keep the last known weights when the settings table is unavailable.
  }

  fetchedAt = Date.now();
  return cachedWeights;
}

export function getCachedRecommendationWeights(): RecommendationWeights {
  return cachedWeights;
}
