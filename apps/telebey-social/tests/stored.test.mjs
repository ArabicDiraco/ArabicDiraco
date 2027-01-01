import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { copyFileSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, test } from 'node:test';
import { backupStatus, dropOldBackups, makeBackup, restoreBackup, sendBackups } from '../src/lib/backup.mjs';
import { closeDb, getDb, getMessage, initDb, insertMessage, listApprovals, listAudit, listBackups, listMessages, logAudit, tidy } from '../src/lib/db.mjs';
import { drainQueueNow, ingestInboundMessage } from '../src/lib/queue.mjs';
import { checkSpam, resetRateLimits } from '../src/lib/spam.mjs';
import { sanitizeForLog, stripAiSymbols, withoutPeople } from '../src/lib/sanitize.mjs';
import { detectIntent, detectLanguage } from '../src/lib/ai.mjs';
import { ownFolder } from './kit.mjs';

/** What stays behind on the disk: locked, checked, not longer than needed, and possible to put back. */

let folder;
const file = () => process.env.SOCIAL_DB_PATH;
beforeEach(() => { closeDb(); resetRateLimits(); folder = ownFolder(); initDb(); });
afterEach(() => {
  closeDb();
  folder.remove();
  for (const name of ['DATA_KEY', 'DATA_KEY_OLD', 'S3_BACKUP_BUCKET_PRIMARY', 'S3_BACKUP_BUCKET_STOCKHOLM', 'S3_ENDPOINT', 'AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY']) delete process.env[name];
});

const PRIVATE = ['Fatima Al Zahra', 'fatima_z', '971501234567', 'my order for the hospital'];
const write = (more = {}) => insertMessage({ platform: 'whatsapp', kind: 'dm', externalId: 'wamid.SECRETID', senderId: PRIVATE[2], senderHandle: PRIVATE[1], threadId: PRIVATE[2], incomingText: `${PRIVATE[0]} asks about ${PRIVATE[3]}`, ...more }).message;
/** Everything on the disk under this folder, as bytes. */
const disk = (dir) => readdirSync(dir, { recursive: true }).map((f) => join(dir, f)).filter((f) => statSync(f).isFile()).map((f) => readFileSync(f).toString('latin1')).join('\n');

test('nothing a customer wrote, and not who they are, can be read from the disk or from a backup', async () => {
  const msg = write();
  logAudit('admin:Sara', 'SOCIAL_APPROVE', msg.id, `about ${PRIVATE[0]}`);
  ingestInboundMessage({ platform: 'telegram', kind: 'dm', externalId: '1', senderId: PRIVATE[2], senderHandle: PRIVATE[1], threadId: PRIVATE[2], text: `refund for ${PRIVATE[0]}, ${PRIVATE[3]}` });
  await drainQueueNow();
  await makeBackup();
  const all = disk(folder.dir);
  for (const secret of [...PRIVATE, 'wamid.SECRETID']) assert.ok(!all.includes(secret), secret);
  assert.equal(getMessage(msg.id).incomingText, `${PRIVATE[0]} asks about ${PRIVATE[3]}`);
  assert.equal(listAudit(10).find((a) => a.actor === 'admin:Sara').details, `about ${PRIVATE[0]}`);
  if (process.getuid?.() !== undefined) assert.equal(statSync(file()).mode & 0o077, 0);
});

test('a locked piece can’t be moved to somebody else, or changed', () => {
  const a = write({ externalId: 'a' });
  const b = write({ externalId: 'b', incomingText: 'Give me my money' });
  const text = (id) => getDb().prepare('SELECT incoming_text FROM social_messages WHERE id = ?').get(id).incoming_text;
  const put = (value) => getDb().prepare('UPDATE social_messages SET incoming_text = ? WHERE id = ?').run(value, a.id);
  const own = text(a.id);
  put(text(b.id));
  assert.throws(() => getMessage(a.id));
  put(own.slice(0, -4) + (own.endsWith('AAAA') ? 'BBBB' : 'AAAA'));
  assert.throws(() => getMessage(a.id));
  put('Not locked at all');
  assert.throws(() => getMessage(a.id), /Not locked/);
  put(own);
  assert.ok(getMessage(a.id));
});

test('with the wrong key the chatbot doesn’t start, and a new key locks everything again', () => {
  const msg = write();
  const first = process.env.DATA_KEY;
  closeDb();
  process.env.DATA_KEY = randomBytes(32).toString('base64');
  assert.throws(() => initDb(), /key that isn't here/);
  process.env.DATA_KEY_OLD = first;
  initDb();
  assert.equal(getMessage(msg.id).senderId, PRIVATE[2]);
  closeDb();
  delete process.env.DATA_KEY_OLD;
  initDb();
  assert.equal(getMessage(msg.id).senderId, PRIVATE[2]);
  assert.equal(insertMessage({ platform: 'whatsapp', externalId: 'wamid.SECRETID', senderId: 'x', incomingText: 'again' }).duplicate, true, 'still knows this one');
  process.env.DATA_KEY = 'too short';
  closeDb();
  assert.throws(() => initDb(), /isn't a key of 32 bytes/);
});

test('without DATA_KEY it makes a key that only the server can read', () => {
  closeDb();
  delete process.env.DATA_KEY;
  process.env.SOCIAL_DB_PATH = join(folder.dir, 'own', 'x.sqlite');
  initDb();
  const msg = write();
  closeDb();
  initDb();
  assert.equal(getMessage(msg.id).senderHandle, PRIVATE[1]);
  assert.equal(statSync(join(folder.dir, 'own', 'data.key')).mode & 0o777, 0o600);
});

test('a database from before this version gets locked, and keeps everything', () => {
  closeDb();
  rmSync(file());
  // The tables exactly as the first version made them.
  const old = new DatabaseSync(file());
  old.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE social_messages (id TEXT PRIMARY KEY, platform TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'dm', external_id TEXT NOT NULL DEFAULT '', sender_id TEXT NOT NULL DEFAULT '', sender_handle TEXT NOT NULL DEFAULT '', thread_id TEXT NOT NULL DEFAULT '', incoming_text TEXT NOT NULL DEFAULT '', language TEXT NOT NULL DEFAULT 'en', intent TEXT NOT NULL DEFAULT 'general', urgent INTEGER NOT NULL DEFAULT 0, draft_reply TEXT NOT NULL DEFAULT '', final_reply TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'queued', slack_channel TEXT NOT NULL DEFAULT '', slack_ts TEXT NOT NULL DEFAULT '', provider_response TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE UNIQUE INDEX idx_social_messages_dedupe ON social_messages (platform, external_id) WHERE external_id <> '';
    CREATE TABLE social_jobs (id TEXT PRIMARY KEY, message_id TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', attempts INTEGER NOT NULL DEFAULT 0, max_attempts INTEGER NOT NULL DEFAULT 4, next_run_at TEXT NOT NULL, last_error TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE social_approvals (id TEXT PRIMARY KEY, message_id TEXT NOT NULL, slack_channel TEXT NOT NULL DEFAULT '', slack_ts TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'pending', decided_by TEXT NOT NULL DEFAULT '', decided_at TEXT, edited_reply TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL);
    CREATE TABLE social_audit (id TEXT PRIMARY KEY, actor TEXT NOT NULL, action TEXT NOT NULL, target_id TEXT NOT NULL DEFAULT '', details TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL);
  `);
  const now = new Date().toISOString();
  for (let i = 0; i < 300; i++) old.prepare("INSERT INTO social_messages (id, platform, external_id, sender_id, sender_handle, thread_id, incoming_text, draft_reply, status, created_at, updated_at) VALUES (?, 'whatsapp', ?, ?, ?, ?, ?, 'A draft', 'pending_approval', ?, ?)").run(`msg_${i}`, `wamid.${i}`, PRIVATE[2], PRIVATE[1], PRIVATE[2], `${PRIVATE[0]} ${i} ${PRIVATE[3]}`, now, now);
  for (const [id, status] of [['apr_1', 'pending'], ['apr_2', 'pending'], ['apr_3', 'approved']]) old.prepare("INSERT INTO social_approvals (id, message_id, status, created_at) VALUES (?, 'msg_7', ?, ?)").run(id, status, now);
  old.prepare("INSERT INTO social_audit (id, actor, action, details, created_at) VALUES ('aud_1', 'bot', 'X', ?, ?)").run(PRIVATE[0], now);
  old.close();
  assert.ok(disk(folder.dir).includes(PRIVATE[0]));

  initDb();
  assert.equal(listMessages(500).length, 300);
  assert.equal(getMessage('msg_42').incomingText, `${PRIVATE[0]} 42 ${PRIVATE[3]}`);
  assert.equal(insertMessage({ platform: 'whatsapp', externalId: 'wamid.42', senderId: 'x', incomingText: 'x' }).duplicate, true);
  assert.deepEqual(listApprovals().map((a) => [a.id, a.status]), [['apr_3', 'approved']], 'one that was sent stays the one');
  assert.equal(listAudit()[0].details, PRIVATE[0]);
  for (const secret of PRIVATE) assert.ok(!disk(folder.dir).includes(secret), secret);
});

test('everything goes after a while', () => {
  const at = (days) => new Date(Date.now() - days * 86_400_000).toISOString();
  const add = (id, status, days) => { const m = write({ id, externalId: id, status }); getDb().prepare('UPDATE social_messages SET created_at = ? WHERE id = ?').run(at(days), m.id); };
  add('new', 'sent', 89); add('old', 'sent', 91); add('spam-new', 'spam_blocked', 13); add('spam-old', 'spam_blocked', 15);
  assert.deepEqual([tidy().messages, listMessages().map((m) => m.id).sort()], [1, ['new', 'spam-new']]);
});

test('a backup can be put back, and only a whole one with the right key', async () => {
  const msg = write();
  const { file: name, messages, bytes } = await makeBackup();
  assert.ok(messages === 1 && bytes > 100);
  const whole = join(process.env.BACKUP_DIR, name);
  assert.deepEqual(readdirSync(process.env.BACKUP_DIR), [name], 'nothing readable stays behind');
  assert.equal(statSync(whole).mode & 0o777, 0o600);
  assert.equal(backupStatus().late, false);

  write({ externalId: 'later', incomingText: 'After the backup' });
  closeDb();
  const back = await restoreBackup(whole, file());
  assert.equal(back.messages, 1);
  assert.ok(existsSync(back.old), 'what was there before stays');
  initDb();
  assert.deepEqual(listMessages().map((m) => m.id), [msg.id]);

  const broken = join(folder.dir, 'broken.backup');
  for (const spoil of [(b) => { b[b.length >> 1] ^= 1; return b; }, (b) => b.subarray(0, -1), (b) => { b[9] ^= 1; return b; }, () => Buffer.from('nothing'), () => Buffer.alloc(0)]) {
    writeFileSync(broken, spoil(Buffer.from(readFileSync(whole))));
    await assert.rejects(restoreBackup(broken, join(folder.dir, 'new.sqlite')));
    assert.ok(!existsSync(join(folder.dir, 'new.sqlite')));
  }
  assert.deepEqual(readdirSync(folder.dir).filter((f) => /\.(new|backup)$/.test(f)), ['broken.backup']);
});

test('copies go to every bucket, and a bucket that is away gets it the next time', async () => {
  const got = new Map();
  let away = 'stockholm-bucket';
  const s3 = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c)).on('end', () => {
      if (req.url.startsWith(`/${away}/`)) return res.writeHead(503).end('<Error><Code>SlowDown</Code></Error>');
      got.set(req.url, Buffer.concat(chunks));
      res.end();
    });
  });
  await new Promise((r) => s3.listen(0, '127.0.0.1', r));
  Object.assign(process.env, { S3_ENDPOINT: `http://127.0.0.1:${s3.address().port}`, S3_BACKUP_BUCKET_PRIMARY: 'singapore-bucket', S3_BACKUP_BUCKET_STOCKHOLM: away, AWS_ACCESS_KEY_ID: 'id', AWS_SECRET_ACCESS_KEY: 'secret' });
  const { file: name } = await makeBackup();
  assert.equal(await sendBackups(), 1);
  assert.deepEqual(listBackups()[0].places, { here: 'ok', singapore: 'ok', stockholm: 'failed' });
  assert.equal(listBackups()[0].error, 'stockholm: HTTP 503 SlowDown');
  away = '';
  assert.equal(await sendBackups(), 1);
  assert.equal(await sendBackups(), 0);
  assert.deepEqual([listBackups()[0].places.stockholm, listBackups()[0].error], ['ok', '']);
  assert.deepEqual([...got.keys()].sort(), [`/singapore-bucket/telebey-social/${name}`, `/stockholm-bucket/telebey-social/${name}`]);
  assert.deepEqual(got.get(`/singapore-bucket/telebey-social/${name}`), readFileSync(join(process.env.BACKUP_DIR, name)));
  s3.close();
});

test('old copies go, but never the newest three', async () => {
  const { file: name } = await makeBackup();
  const { utimesSync } = await import('node:fs');
  const old = new Date(Date.now() - 30 * 86_400_000);
  for (const day of ['01', '02', '03', '04']) {
    const copy = join(process.env.BACKUP_DIR, `telebey-social-202001${day}T000000Z.backup`);
    copyFileSync(join(process.env.BACKUP_DIR, name), copy);
    utimesSync(copy, old, old);
  }
  writeFileSync(join(process.env.BACKUP_DIR, 'something-of-yours.txt'), 'x');
  assert.equal(dropOldBackups(), 2);
  assert.deepEqual(readdirSync(process.env.BACKUP_DIR).sort(), ['something-of-yours.txt', 'telebey-social-20200103T000000Z.backup', 'telebey-social-20200104T000000Z.backup', name].sort());
});

test('when the server falls over while an answer is on its way, a person looks first', async () => {
  closeDb();
  const env = { ...process.env, TEST_MODE: 'false', TELEGRAM_BOT_TOKEN: '1:x', PORT: '0', ADMIN_PORT: '0', HOST: '127.0.0.1' };
  const server = resolve(import.meta.dirname, '../src/server.mjs');
  const hang = join(mkdtempSync(join(tmpdir(), 'hang-')), 'hang.mjs');
  // Telegram never answers, and the question is in line from the start.
  writeFileSync(hang, `
    const real = globalThis.fetch;
    globalThis.fetch = (url, o) => String(url).includes('api.telegram.org') ? (console.log('ON ITS WAY'), new Promise(() => {})) : real(url, o);
    if (process.env.ASK) (await import(${JSON.stringify(resolve(import.meta.dirname, '../src/lib/queue.mjs'))})).ingestInboundMessage({ platform: 'telegram', kind: 'dm', externalId: '1', senderId: '5', senderHandle: 'kim', threadId: '5', text: 'How does it work?' });
  `);
  const run = (more, word) => new Promise((done, stop) => {
    const child = spawn(process.execPath, ['--import', hang, server], { env: { ...env, ...more } });
    let out = '';
    const timer = setTimeout(() => { child.kill('SIGKILL'); stop(new Error(`Never said ${word}: ${out}`)); }, 8000);
    const listen = (d) => { out += d; if (out.includes(word)) { clearTimeout(timer); child.kill('SIGKILL'); child.on('exit', () => done(out)); } };
    child.stdout.on('data', listen);
    child.stderr.on('data', listen);
  });
  await run({ ASK: '1' }, 'ON ITS WAY');
  const out = await run({}, 'For Admin only');
  assert.match(out, /1 answers were on their way/);
  rmSync(hang);
  initDb();
  const [approval] = listApprovals();
  assert.equal(approval.status, 'pending');
  assert.match(approval.note, /Look there whether it arrived/);
  assert.equal(getMessage(approval.messageId).status, 'pending_approval');
});

test('codes and cards are hidden, and ordinary words and numbers stay', () => {
  for (const [text, hidden] of [['my password is hunter22', 'hunter22'], ['wachtwoord: geheim99', 'geheim99'], ['mot de passe est soleil22', 'soleil22'], ['OTP is 482913', '482913'], ['كلمة المرور هي abc12345', 'abc12345'], ['card 4242 4242 4242 4242 thanks', '4242 4242'], ['LPA:1$smdp.example$ABC-DEF', 'smdp.example'], ['Bearer abcdefghijklmnop', 'abcdefghijklmnop']]) {
    assert.ok(!sanitizeForLog(text).includes(hidden), text);
    assert.match(sanitizeForLog(text), /\[REDACTED\]/);
  }
  for (const text of ['My code is not working', 'My password is wrong', 'SIM 8988211000000123456 has no signal', 'Order 1234567890123', 'Call +971 50 123 4567', 'The pin is broken']) assert.equal(sanitizeForLog(text), text);
  assert.equal(withoutPeople('I am @omar, omar@x.com, +971 50 123 4567'), 'I am [name], [email], [number]');
  assert.equal(stripAiSymbols('Certainly! **Yes** — we do 😀'), 'Yes, we do');
});

test('the words people use lead to the right subject', () => {
  const subject = (text) => detectIntent(text).intent;
  for (const [text, intent] of [
    ['I have an issue with my postcode', 'support'], ['Can I download the app?', 'general'], ['Is it necessary to restart?', 'general'], ['Hi, I am Zainab', 'general'], ['We don’t need it', 'general'],
    ['I will sue you', 'complaint'], ['It is not working', 'complaint'], ['How much is 5GB?', 'price'], ['5 gb please', 'price'], ['I want my money back', 'refund'],
    ['Bonjour, je veux du café', 'general'], ['هل تعمل على دو؟', 'spn'], ['دولة الإمارات', 'general'], ['اسم الشبكة', 'spn'], ['بكم الباقة؟', 'price'], ['أريد استرداد المبلغ', 'refund'], ['والأسعار؟', 'price'], ['Hoeveel kost het?', 'price'], ['Mijn sim werkt niet', 'complaint'], ['Ma carte ne fonctionne pas', 'complaint'], ['Partnership?', 'partner'], ['We are a VC', 'investor'], ['eSIM', 'esim_how']
  ]) assert.equal(subject(text), intent, text);
  assert.equal(detectIntent('No signal on du').networkIssue, true);
  assert.equal(detectIntent('je veux du pain').networkIssue, false);
  for (const [text, lang] of [['Hello', 'en'], ['Hallo, hoe werkt het?', 'nl'], ['Bonjour, combien ?', 'fr'], ['مرحبا', 'ar'], ['ok', 'en'], ['Is the café open?', 'en'], ['Is een eSIM ook voor mijn iPhone?', 'nl'], ['How does it work in Dubai', 'en']]) assert.equal(detectLanguage(text), lang, text);
});

test('spam and the same words again don’t get in line', () => {
  const spam = (text, senderId = 'a') => checkSpam({ platform: 'x', senderId, text }).spam;
  assert.equal(spam('Crypto giveaway!'), true);
  assert.equal(spam('see https://a.b https://c.d https://e.f'), true);
  assert.equal(spam(''), true);
  assert.equal(spam('Hello'), false);
  assert.equal(spam('Hello'), true);
  assert.equal(spam('Hello', 'b'), false);
});
