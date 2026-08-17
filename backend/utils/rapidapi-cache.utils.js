import axios from "axios";

/**
 * Centralized RapidAPI JSearch client with caching.
 *
 * This module ensures:
 *   1. A single shared in-memory cache across all controllers
 *   2. Long cache TTL (6 hours) to minimize redundant API calls
 *   3. Normalized cache keys so minor query variations don't waste quota
 *   4. No daily request limit — calls are unlimited
 */

// ─── Configuration ─────────────────────────────────────────────
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;           // 6 hours
const MAX_CACHE_ENTRIES = 100;                       // prevent memory leaks

// ─── State ─────────────────────────────────────────────────────
const cache = new Map();
let totalRequestCount = 0;

// ─── Cache key normalization ──────────────────────────────────
function normalizeQueryForCache(query = "") {
  return String(query)
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function buildCacheKey(query, location, page = 1) {
  const normQ = normalizeQueryForCache(query);
  const normL = normalizeQueryForCache(location || "india");
  return `jsearch:${normQ}:${normL}:p${page}`;
}

// ─── Cache eviction (LRU-like: evict oldest first) ────────────
function evictIfNeeded() {
  if (cache.size <= MAX_CACHE_ENTRIES) return;

  // Find and delete the oldest entry
  let oldestKey = null;
  let oldestTimestamp = Infinity;

  for (const [key, entry] of cache) {
    if (entry.timestamp < oldestTimestamp) {
      oldestTimestamp = entry.timestamp;
      oldestKey = key;
    }
  }

  if (oldestKey) {
    cache.delete(oldestKey);
  }
}

// ─── Public API ────────────────────────────────────────────────

/**
 * Search JSearch via RapidAPI, using caching (no rate limit).
 *
 * @param {Object} options
 * @param {string} options.query    - The search query (e.g. "Full Stack Developer React")
 * @param {string} [options.location] - Location string (defaults to "India")
 * @param {number} [options.page]     - Page number (defaults to 1)
 * @param {number} [options.numPages] - Number of pages (defaults to 1)
 * @returns {Promise<{data: Array, fromCache: boolean, rateLimited: boolean}>}
 */
export async function searchJSearchCached({
  query,
  location = "India",
  page = 1,
  numPages = 1,
} = {}) {
  const cacheKey = buildCacheKey(query, location, page);

  // 1. Check cache (still valid?)
  if (cache.has(cacheKey)) {
    const entry = cache.get(cacheKey);
    if (Date.now() - entry.timestamp < CACHE_TTL_MS) {
      return { data: entry.data, fromCache: true, rateLimited: false };
    }
    // expired → remove
    cache.delete(cacheKey);
  }

  // 2. Check API key
  if (!process.env.RAPIDAPI_KEY) {
    console.warn("[RapidAPI Cache] Missing RAPIDAPI_KEY. External jobs disabled.");
    return { data: [], fromCache: false, rateLimited: false };
  }


  // 4. Actually call the API
  const fullQuery = `${query} in ${location || "India"}`;
  try {
    const response = await axios.get("https://jsearch.p.rapidapi.com/search", {
      params: { query: fullQuery, num_pages: numPages, page },
      headers: {
        "x-rapidapi-key": process.env.RAPIDAPI_KEY,
        "x-rapidapi-host": "jsearch.p.rapidapi.com",
      },
      timeout: 15000,
    });

    totalRequestCount++;
    console.log(
      `[RapidAPI Cache] API call #${totalRequestCount}. ` +
      `Query: "${fullQuery}", Results: ${response.data?.data?.length ?? 0}`,
    );

    const results = response.data?.data || [];

    // Store in cache
    evictIfNeeded();
    cache.set(cacheKey, {
      timestamp: Date.now(),
      data: results,
    });

    return { data: results, fromCache: false, rateLimited: false };
  } catch (error) {
    if (error.response?.status === 429) {
      console.warn("[RapidAPI Cache] Rate limit hit (429) by RapidAPI server.");

      // Try stale cache as fallback
      const staleMatch = findBestStaleMatch(query, location);
      if (staleMatch) {
        return { data: staleMatch.data, fromCache: true, rateLimited: true };
      }

      return { data: [], fromCache: false, rateLimited: true };
    }

    console.error("[RapidAPI Cache] API error:", error.message);
    throw error;
  }
}

/**
 * Try to find an older cache entry that partially matches the query,
 * even if the exact key is expired. Better than returning nothing.
 */
function findBestStaleMatch(query, location) {
  const normQ = normalizeQueryForCache(query);
  const normL = normalizeQueryForCache(location || "india");
  const queryWords = normQ.split(" ").filter(Boolean);

  let bestMatch = null;
  let bestScore = 0;

  for (const [key, entry] of cache) {
    // Must be same location
    if (!key.includes(`:${normL}:`)) continue;

    // Count how many query words appear in the cache key
    const matchCount = queryWords.filter((word) => key.includes(word)).length;
    const score = queryWords.length > 0 ? matchCount / queryWords.length : 0;

    if (score > bestScore && entry.data?.length > 0) {
      bestScore = score;
      bestMatch = entry;
    }
  }

  return bestScore >= 0.4 ? bestMatch : null;
}

/**
 * Get current status (for diagnostics/admin endpoints).
 */
export function getRateLimitStatus() {
  return {
    totalRequestCount,
    cacheSize: cache.size,
    cacheTTLMinutes: CACHE_TTL_MS / 60_000,
  };
}

/**
 * Clear all cached data (for admin/debug use).
 */
export function clearCache() {
  cache.clear();
}
