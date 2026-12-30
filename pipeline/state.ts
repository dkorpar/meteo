// Pipeline state kept between runs (.cache/ locally, the Actions cache in CI).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';

export interface SourceState {
  etag?: string;
  lastModified?: string;
  /** Last successful 200 or 304, epoch s */
  fetchedAt?: number;
}

export interface PipelineState {
  v: 1;
  sources: Record<string, SourceState>;
}

export interface Store {
  state: PipelineState;
  readBody(key: string): string | null;
  writeBody(key: string, body: string): void;
  save(): void;
}

export function openStore(dir: string): Store {
  const statePath = join(dir, 'state.json');
  const bodyPath = (key: string) => join(dir, 'bodies', `${key}.xml.gz`);
  mkdirSync(join(dir, 'bodies'), { recursive: true });

  let state: PipelineState = { v: 1, sources: {} };
  if (existsSync(statePath)) {
    try {
      state = JSON.parse(readFileSync(statePath, 'utf8')) as PipelineState;
    } catch {
      // A corrupt state only costs one full download
    }
  }

  return {
    state,
    readBody: key => (existsSync(bodyPath(key)) ? gunzipSync(readFileSync(bodyPath(key))).toString('utf8') : null),
    writeBody: (key, body) => writeFileSync(bodyPath(key), gzipSync(body)),
    save: () => writeFileSync(statePath, `${JSON.stringify(state, null, 2)}\n`),
  };
}

/** pipeline/fixtures/{key}.{ext}.gz, or null */
export function readFixture(dir: string, key: string, ext = 'xml'): string | null {
  const path = join(dir, `${key}.${ext}.gz`);
  return existsSync(path) ? gunzipSync(readFileSync(path)).toString('utf8') : null;
}
