import { describe, expect, it, vi } from 'vitest';
import { type FetchDeps, fetchSource } from './fetch.ts';
import type { Source } from './sources.ts';

const source: Source = { key: '7d', url: 'https://example.test/7d.xml', required: true };

function deps(responses: (Response | Error)[], stored: string | null = null) {
  const bodies = new Map<string, string>(stored === null ? [] : [['7d', stored]]);
  const fetchMock = vi.fn(async () => {
    const next = responses.shift();
    if (!next) throw new Error('no more responses');
    if (next instanceof Error) throw next;
    return next;
  });
  const d: FetchDeps = {
    fetch: fetchMock as unknown as typeof fetch,
    sleep: vi.fn(async () => {}),
    now: () => 1000,
    readBody: key => bodies.get(key) ?? null,
    writeBody: (key, body) => bodies.set(key, body),
    userAgent: 'test',
  };
  return { d, fetchMock, bodies };
}

const ok = (body: string, headers: Record<string, string> = {}) => new Response(body, { status: 200, headers });

describe('fetchSource', () => {
  it('stores a 200 body and its validators', async () => {
    const { d, bodies } = deps([ok('<a/>', { etag: '"x"', 'last-modified': 'Tue, 29 Dec 2026 19:26:01 GMT' })]);
    const r = await fetchSource(source, undefined, d);
    expect(r.status).toBe('fresh');
    expect(r.state).toEqual({ etag: '"x"', lastModified: 'Tue, 29 Dec 2026 19:26:01 GMT', fetchedAt: 1000 });
    expect(bodies.get('7d')).toBe('<a/>');
  });

  it('sends validators and reuses the stored body on 304', async () => {
    const { d, fetchMock } = deps([new Response(null, { status: 304 })], '<old/>');
    const r = await fetchSource(source, { etag: '"x"', lastModified: 'L' }, d);
    expect(r).toMatchObject({ status: 'unchanged', body: '<old/>' });
    const headers = (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].headers as Record<string, string>;
    expect(headers['If-None-Match']).toBe('"x"');
    expect(headers['If-Modified-Since']).toBe('L');
    expect(headers['Accept-Encoding']).toBe('gzip');
  });

  it('refetches without validators when a 304 has no stored body', async () => {
    const { d, fetchMock } = deps([new Response(null, { status: 304 }), ok('<new/>')]);
    const r = await fetchSource(source, { etag: '"x"' }, d);
    expect(r).toMatchObject({ status: 'fresh', body: '<new/>' });
    const second = (fetchMock.mock.calls[1] as unknown as [string, RequestInit])[1].headers as Record<string, string>;
    expect(second['If-None-Match']).toBeUndefined();
  });

  it('retries after a 404 and a network error', async () => {
    const { d } = deps([new Response('nope', { status: 404 }), new Error('timeout'), ok('<a/>')]);
    const r = await fetchSource(source, undefined, d);
    expect(r.status).toBe('fresh');
    expect(d.sleep).toHaveBeenCalledWith(5000);
    expect(d.sleep).toHaveBeenCalledWith(15000);
  });

  it('falls back to the stored body as stale after three failures', async () => {
    const { d } = deps([new Error('a'), new Error('b'), new Error('c')], '<old/>');
    const r = await fetchSource(source, { etag: '"x"', fetchedAt: 5 }, d);
    expect(r).toMatchObject({ status: 'stale', body: '<old/>', state: { etag: '"x"', fetchedAt: 5 } });
  });

  it('reports missing when nothing is stored', async () => {
    const { d } = deps([new Error('a'), new Error('b'), new Error('c')]);
    expect((await fetchSource(source, undefined, d)).status).toBe('missing');
  });
});
