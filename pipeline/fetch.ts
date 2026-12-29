// Conditional GET with retries and keep-last-good (Requirement 1).
import type { Source } from './sources.ts';
import type { SourceState } from './state.ts';

export type FetchStatus = 'fresh' | 'unchanged' | 'stale' | 'missing';

export interface FetchResult {
  body: string | null;
  status: FetchStatus;
  state: SourceState;
  /** Last HTTP status or error message, for the log */
  detail: string;
}

export interface FetchDeps {
  fetch: typeof fetch;
  sleep: (ms: number) => Promise<void>;
  now: () => number;
  readBody: (key: string) => string | null;
  writeBody: (key: string, body: string) => void;
  userAgent: string;
}

export const RETRY_DELAYS = [0, 5_000, 15_000];
const TIMEOUT_MS = 30_000;

export async function fetchSource(
  source: Source,
  prev: SourceState | undefined,
  deps: FetchDeps,
): Promise<FetchResult> {
  let detail = '';
  let conditional = true;

  for (const delay of RETRY_DELAYS) {
    if (delay) await deps.sleep(delay);
    const headers: Record<string, string> = { 'Accept-Encoding': 'gzip', 'User-Agent': deps.userAgent };
    if (conditional && prev?.etag) headers['If-None-Match'] = prev.etag;
    if (conditional && prev?.lastModified) headers['If-Modified-Since'] = prev.lastModified;

    try {
      const res = await deps.fetch(source.url, { headers, signal: AbortSignal.timeout(TIMEOUT_MS) });
      detail = String(res.status);
      if (res.status === 304) {
        const body = deps.readBody(source.key);
        if (body !== null) return { body, status: 'unchanged', state: { ...prev, fetchedAt: deps.now() }, detail };
        // Validators survived but the body did not: ask again without them
        conditional = false;
        continue;
      }
      if (res.ok) {
        const body = await res.text();
        deps.writeBody(source.key, body);
        const state: SourceState = { fetchedAt: deps.now() };
        const etag = res.headers.get('etag');
        const lastModified = res.headers.get('last-modified');
        if (etag) state.etag = etag;
        if (lastModified) state.lastModified = lastModified;
        return { body, status: 'fresh', state, detail };
      }
    } catch (error) {
      detail = error instanceof Error ? error.message : String(error);
    }
  }

  const stored = deps.readBody(source.key);
  return stored !== null
    ? { body: stored, status: 'stale', state: prev ?? {}, detail }
    : { body: null, status: 'missing', state: prev ?? {}, detail };
}
