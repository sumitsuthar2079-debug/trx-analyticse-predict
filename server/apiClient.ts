import { parseHistoryResponse, parseScheduleResponse } from '../shared/wingo.ts';
import type { AuthoritativeSchedule, SettledResultRecord } from '../shared/types.ts';

export const SCHEDULE_ENDPOINT =
  'https://draw.ar-lottery01.com/TrxWinGo/TrxWinGo_1M.json';
export const HISTORY_ENDPOINT =
  'https://draw.ar-lottery01.com/TrxWinGo/TrxWinGo_1M/GetHistoryIssuePage.json';

const REQUEST_TIMEOUT_MS = 6000;
const MAX_RETRIES = 2;

export interface FetchMetrics {
  latencyMs: number;
  httpStatus: number;
  serverDateMs: number | null;
}

async function fetchJsonWithRetry(
  url: string,
  timeoutMs: number = REQUEST_TIMEOUT_MS,
  maxRetries: number = MAX_RETRIES,
): Promise<{ payload: unknown; metrics: FetchMetrics }> {
  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const startedAt = Date.now();

    try {
      // Cache-bust query param prevents stale edge CDN caching across rapid period transitions
      const separator = url.includes('?') ? '&' : '?';
      const targetUrl = `${url}${separator}ts=${Date.now()}`;

      const response = await fetch(targetUrl, {
        method: 'GET',
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
          'Cache-Control': 'no-cache, no-store',
        },
      });

      const latencyMs = Date.now() - startedAt;
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} ${response.statusText}`);
      }

      const dateHeader = response.headers.get('date');
      const parsedDate = dateHeader ? Date.parse(dateHeader) : Number.NaN;
      const serverDateMs = Number.isFinite(parsedDate) ? parsedDate : null;

      const text = await response.text();
      const payload = JSON.parse(text) as unknown;
      return {
        payload,
        metrics: {
          latencyMs,
          httpStatus: response.status,
          serverDateMs,
        },
      };
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      if (attempt < maxRetries) {
        const backoffMs = 350 * Math.pow(2, attempt);
        await new Promise((resolve) => setTimeout(resolve, backoffMs));
      }
    } finally {
      clearTimeout(timer);
    }
  }

  throw lastError ?? new Error('Upstream request failed');
}

export async function fetchAuthoritativeSchedule(): Promise<{
  schedule: AuthoritativeSchedule;
  metrics: FetchMetrics;
}> {
  const { payload, metrics } = await fetchJsonWithRetry(SCHEDULE_ENDPOINT);
  const schedule = parseScheduleResponse(payload, Date.now());
  return { schedule, metrics };
}

export async function fetchOfficialHistory(): Promise<{
  records: SettledResultRecord[];
  serviceTimeMs: number | null;
  metrics: FetchMetrics;
}> {
  const { payload, metrics } = await fetchJsonWithRetry(HISTORY_ENDPOINT);
  const parsed = parseHistoryResponse(payload);
  return {
    records: parsed.records,
    serviceTimeMs: parsed.serviceTimeMs,
    metrics,
  };
}
