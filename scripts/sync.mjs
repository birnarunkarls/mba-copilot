// Upload the new and changed files in a folder (such as a Google Drive folder kept on this
// computer) to your copilot. Never deletes anything because a file left the folder.
// It asks for your site password each time and doesn't save it.
//
//   npm run sync -- --folder "<folder>" --site https://<your site>   (first time)
//   npm run sync                                                     (after that)
//   npm run sync -- --dry-run                                        (list, upload nothing)
import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { basename, join, relative, resolve, sep } from 'node:path';
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import { embedOrDiscard, replaceIdsFor } from '../lib/uploads.ts';
import { documentPath, endsWithAny, GOOGLE_NATIVE, needsUpload, siteOrigin, SUPPORTED } from './sync-lib.mjs';

const STATE_FILE = join(fileURLToPath(new URL('..', import.meta.url)), '.drive-sync.json');
const PART_BYTES = 3.5 * 1024 * 1024;
const DIRECT_LIMIT = 4 * 1024 * 1024;
const BATCH = 25;

const cookies = new Map();
let site;

/** Ask in the terminal, showing nothing of what's typed. */
function askPassword() {
  if (!process.stdin.isTTY) {
    throw new Error('Run this yourself in a terminal window: it needs to ask for your site password.');
  }
  process.stdout.write('Your site password (typing stays hidden): ');
  const silent = new Writable({ write: (_chunk, _encoding, done) => done() });
  const reader = createInterface({ input: process.stdin, output: silent, terminal: true });
  return new Promise((done) => {
    reader.question('', (answer) => {
      reader.close();
      process.stdout.write('\n');
      done(answer);
    });
  });
}

async function request(path, options = {}) {
  const headers = { ...options.headers };
  headers.cookie = [...cookies].map(([k, v]) => `${k}=${v}`).join('; ');
  const res = await fetch(`${site}${path}`, { ...options, headers, redirect: 'manual' });
  for (const line of res.headers.getSetCookie()) {
    const [pair] = line.split(';');
    const at = pair.indexOf('=');
    cookies.set(pair.slice(0, at), pair.slice(at + 1));
  }
  return res;
}

async function json(path, options) {
  const res = await request(path, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.detail || data.error || `the site answered ${res.status}`);
  return data;
}

const post = (path, body) =>
  json(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

async function signIn(password) {
  const { csrfToken } = await json('/api/auth/csrf');
  await request('/api/auth/callback/credentials', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ csrfToken, password }),
  });
  const session = await json('/api/auth/session');
  if (!session?.user) throw new Error('Sign-in failed. Check the password and the site address.');
}

async function upload(content, path, replaceIds) {
  let extracted;
  if (content.length <= DIRECT_LIMIT) {
    const form = new FormData();
    form.append('file', new Blob([content]), basename(path));
    form.append('filename', path);
    form.append('replace_ids', JSON.stringify(replaceIds));
    extracted = await json('/api/backend/extract', { method: 'POST', body: form });
  } else {
    const parts = [];
    for (let start = 0, partNumber = 1; start < content.length; start += PART_BYTES, partNumber++) {
      const form = new FormData();
      form.append('chunk', new Blob([content.subarray(start, start + PART_BYTES)]));
      form.append('partNumber', String(partNumber));
      parts.push(await json('/api/upload-chunk?action=part', { method: 'POST', body: form }));
    }
    extracted = await post('/api/upload-chunk?action=extract', { parts, filename: path, replace_ids: replaceIds });
  }
  const { document_id, filename, uploaded_at, total_chunks, chunks } = extracted;
  await embedOrDiscard(
    async () => {
      for (let i = 0; i < chunks.length; i += BATCH) {
        await post('/api/backend/embed-batch', {
          document_id, filename, uploaded_at, total_chunks, chunks: chunks.slice(i, i + BATCH),
        });
      }
    },
    () => request(`/api/backend/documents/${encodeURIComponent(document_id)}`, { method: 'DELETE' }),
  );
  return document_id;
}

async function listFiles(folder) {
  const entries = await readdir(folder, { recursive: true, withFileTypes: true });
  return entries
    .filter((e) => e.isFile())
    .map((e) => relative(folder, join(e.parentPath, e.name)).split(sep).join('/'))
    .filter((p) => !p.split('/').some((name) => name.startsWith('.') || name.startsWith('~$')))
    .sort();
}

async function main() {
  const { values } = parseArgs({
    options: { folder: { type: 'string' }, site: { type: 'string' }, 'dry-run': { type: 'boolean' } },
  });
  const state = await readFile(STATE_FILE, 'utf8').then(JSON.parse, () => ({}));
  const folder = values.folder ? resolve(values.folder) : state.folder;
  const address = values.site ?? state.site;
  if (!folder || !address) {
    throw new Error('First time: npm run sync -- --folder "<your folder>" --site https://<your site>');
  }
  site = siteOrigin(address);
  // A different folder or site starts a fresh record.
  const files = folder === state.folder && site === state.site ? (state.files ?? {}) : {};
  const save = () => writeFile(STATE_FILE, JSON.stringify({ folder, site, files }, null, 2));

  const names = await listFiles(folder);
  const native = names.filter((n) => endsWithAny(n, GOOGLE_NATIVE));

  await signIn(await askPassword());
  let { documents } = await json('/api/backend/documents');

  const todo = [];
  for (const name of names.filter((n) => endsWithAny(n, SUPPORTED))) {
    const path = documentPath(basename(folder), name);
    if (!path) {
      console.log(`✗ ${name}: this name can't be used. Rename the file.`);
      continue;
    }
    const content = await readFile(join(folder, name));
    const hash = createHash('sha256').update(content).digest('hex');
    if (needsUpload({ path, hash, record: files[name] }, documents)) todo.push({ name, path, hash });
  }

  if (native.length > 0) {
    console.log(`Skipped ${native.length} Google Docs/Slides/Sheets file(s). Download them as PDF into the folder to include them.`);
  }
  if (todo.length === 0) console.log('Nothing new to upload.');

  let failed = 0;
  for (const { name, path, hash } of todo) {
    if (values['dry-run']) {
      console.log(`Would upload: ${path}`);
      continue;
    }
    try {
      const replaceIds = replaceIdsFor(documents, path);
      const id = await upload(await readFile(join(folder, name)), path, replaceIds);
      documents = [...documents.filter((d) => !replaceIds.includes(d.id)), { id, filename: path }];
      files[name] = { hash, id };
      // Saved after each file, so a stopped sync doesn't upload the same files again.
      await save();
      console.log(`✓ ${path}`);
    } catch (err) {
      failed++;
      console.log(`✗ ${path}: ${err.message}`);
    }
  }
  await save();
  if (failed > 0) process.exitCode = 1;
}

main().catch((err) => {
  console.error(`✗ ${err.message}`);
  process.exitCode = 1;
});
