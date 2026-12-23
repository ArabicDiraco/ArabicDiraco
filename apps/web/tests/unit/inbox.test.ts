import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BlobsServer } from '@netlify/blobs/server';
import { getStore } from '@netlify/blobs';
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('$lib/server/localDb', () => ({
  lastingDb: () => {
    throw new Error('no folder');
  }
}));
import { takeMessage } from '$lib/server/inbox';

let visitor = 0;
const send = (fields: Record<string, string>, options = {}, address = `10.0.0.${visitor++}`) =>
  takeMessage(
    { request: new Request('http://x', { method: 'POST', body: new URLSearchParams(fields) }), getClientAddress: () => address },
    'support',
    options
  );
const good = { name: 'Sami', email: 'sami@example.com', message: 'How do I follow a coin?' };
const keep = async () => 'ABC2345';

describe('messages from the website', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('asks for what is missing and gives back what was typed', async () => {
    expect(await send({ ...good, name: ' ' }, { keep })).toMatchObject({ status: 400, data: { error: 'Please enter your name.' } });
    expect(await send({ ...good, email: 'sami' }, { keep })).toMatchObject({ status: 400, data: { values: { email: 'sami', message: good.message } } });
    expect(await send({ ...good, message: 'hi' }, { keep })).toMatchObject({ status: 400 });
    expect(await send({ ...good, message: '' }, { keep, messageRequired: false })).toEqual({ topic: 'support', sent: true, reference: 'ABC2345' });
  });

  it('keeps nothing from a program that fills in the hidden field', async () => {
    const spy = vi.fn(keep);
    expect(await send({ ...good, website: 'http://spam' }, { keep: spy })).toMatchObject({ sent: true });
    expect(spy).not.toHaveBeenCalled();
  });

  it('stops someone who sends one after the other', async () => {
    for (let i = 0; i < 5; i++) expect(await send(good, { keep }, 'same')).toMatchObject({ sent: true });
    expect(await send(good, { keep }, 'same')).toMatchObject({ status: 429 });
    expect(await send(good, { keep }, 'other')).toMatchObject({ sent: true });
  });

  it('says so when a message could not be kept', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await send(good)).toMatchObject({ status: 503, data: { values: { message: good.message } } });
  });

  it("keeps it in Netlify's storage, with the answers to the form's own questions", async () => {
    const directory = mkdtempSync(join(tmpdir(), 'inbox-'));
    const server = new BlobsServer({ directory, token: 't' });
    const { port } = (await server.start()) as { port: number };
    vi.stubEnv(
      'NETLIFY_BLOBS_CONTEXT',
      Buffer.from(JSON.stringify({ edgeURL: `http://127.0.0.1:${port}`, uncachedEdgeURL: `http://127.0.0.1:${port}`, siteID: 's', token: 't' })).toString('base64')
    );
    const answer = (await send({ ...good, area: 'Arjan', other: 'x' }, { details: ['area', 'budget'] })) as { reference: string };
    const store = getStore('messages');
    const { blobs } = await store.list();
    expect(blobs).toHaveLength(1);
    expect(blobs[0].key).toMatch(new RegExp(`^\\d{4}-\\d\\d-\\d\\d/\\d{6}-${answer.reference}$`));
    expect(await store.get(blobs[0].key, { type: 'json' })).toMatchObject({ topic: 'support', name: 'Sami', details: { area: 'Arjan' } });
    await server.stop();
    rmSync(directory, { recursive: true, force: true });
  });
});
