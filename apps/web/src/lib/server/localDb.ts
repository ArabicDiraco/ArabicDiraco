import { accessSync, constants, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { error } from '@sveltejs/kit';
import { createClient, type Client } from '@libsql/client';
import { getTurso, isTursoConfigured } from './turso';

/**
 * Where the website keeps its own tables: Turso when it is set up, else a SQLite file in `.data` next to the server.
 * Some hosts give a server no folder it can keep files in (Netlify). What can be fetched again then goes to the
 * temporary folder; what a person made (likes, saved stories, followed coins) is refused, never quietly lost.
 */
const files = new Map<string, Client>();

function folder(path: string): string | null {
  try {
    mkdirSync(path, { recursive: true });
    accessSync(path, constants.W_OK);
    return path;
  } catch {
    return null;
  }
}

function open(dir: string, file: string): Client {
  const path = resolve(dir, file);
  let client = files.get(path);
  if (!client) {
    client = createClient({ url: `file:${path}` });
    files.set(path, client);
  }
  return client;
}

/** For what people made. Throws a 503 with `unavailable` when there is no place that lasts. */
export function lastingDb(file: string, unavailable: string): Client {
  if (isTursoConfigured()) return getTurso();
  const dir = folder(resolve(process.cwd(), '.data'));
  if (!dir) throw error(503, unavailable);
  return open(dir, file);
}

/** For what can be fetched again, such as news stories. */
export function cacheDb(file: string): Client {
  if (isTursoConfigured()) return getTurso();
  const dir = folder(resolve(process.cwd(), '.data')) ?? folder(resolve(tmpdir(), 'arabic-diraco'));
  if (!dir) throw new Error('This server has no folder it can write to.');
  return open(dir, file);
}
