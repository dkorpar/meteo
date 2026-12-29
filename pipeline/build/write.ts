import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** path (relative to the output dir) -> JSON value */
export type Output = Map<string, unknown>;

export interface WriteResult {
  files: number;
  bytes: number;
  largest: { path: string; bytes: number };
  /** SHA-256 over all files except status.json, so unchanged data can skip the deploy */
  hash: string;
}

export function writeOutput(dir: string, output: Output): WriteResult {
  const hash = createHash('sha256');
  let bytes = 0;
  let largest = { path: '', bytes: 0 };

  for (const [path, value] of [...output].sort(([a], [b]) => a.localeCompare(b))) {
    const json = JSON.stringify(value);
    const full = join(dir, path);
    mkdirSync(join(full, '..'), { recursive: true });
    writeFileSync(full, json);
    const size = Buffer.byteLength(json);
    bytes += size;
    if (size > largest.bytes) largest = { path, bytes: size };
    if (path !== 'status.json') hash.update(`${path}\n${json}\n`);
  }
  return { files: output.size, bytes, largest, hash: hash.digest('hex') };
}
