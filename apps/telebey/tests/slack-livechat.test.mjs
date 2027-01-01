import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { after, before, test } from 'node:test';
import { openSite, until } from './kit/site.mjs';
import { fakeSlack } from './kit/slack.mjs';

const SIGNING_SECRET = 'test_livechat_signing_secret_9876543210abcdef';
const BOT_TOKEN = 'xoxb-test-livechat-secret-token-123456';
const APP_TOKEN = 'xapp-1-test-livechat-app-token-123456';
const CHANNEL_ID = 'C0SUPPORTLIVE';

function signSlackJson(rawBody, secret = SIGNING_SECRET, ts = Math.floor(Date.now() / 1000)) {
  const sig = `v0=${createHmac('sha256', secret).update(`v0:${ts}:${rawBody}`).digest('hex')}`;
  return {
    'content-type': 'application/json',
    'x-slack-request-timestamp': String(ts),
    'x-slack-signature': sig
  };
}

let slack, site;

before(async () => {
  slack = await fakeSlack();
  site = await openSite({
    env: {
      SLACK_API_BASE: slack.api,
      SLACK_SIGNING_SECRET: SIGNING_SECRET,
      SLACK_BOT_TOKEN: BOT_TOKEN,
      SLACK_APP_TOKEN: APP_TOKEN,
      SLACK_CHANNEL_ID: CHANNEL_ID,
      SLACK_CONTACT_INCLUDE_DETAILS: 'true'
    }
  });
});

after(async () => {
  try {
    await site?.close();
  } finally {
    slack?.stop();
  }
});

test('1. Contact form submits to SLACK_CHANNEL_ID with details, source label, and prevents duplicates', async () => {
  const idem = 'contact-idem-key-001';
  const payload = {
    kind: 'support',
    name: 'Lina Al-Mansoor',
    email: 'lina@example.com',
    subject: 'eSIM activation in Dubai',
    message: 'Hello, can you help me activate my UAE eSIM?',
    idempotencyKey: idem
  };

  const first = await site.ask('POST', '/api/telebey/messages', {
    body: payload,
    headers: { 'idempotency-key': idem }
  });
  assert.equal(first.status, 201, first.text);
  assert.equal(first.json.duplicate, false);
  assert.equal(first.json.slack.delivered, true);

  const contactPosts = slack.posts.filter((p) => p.raw.includes(first.json.item.id));
  assert.equal(contactPosts.length, 1);
  assert.equal(contactPosts[0].channel, CHANNEL_ID);
  assert.match(contactPosts[0].raw, /Telebey Website – Contact Form/);
  assert.match(contactPosts[0].raw, /Lina Al-Mansoor/);
  assert.match(contactPosts[0].raw, /lina@example\.com/);
  assert.match(contactPosts[0].raw, /eSIM activation in Dubai/);

  // Re-submitting with the same idempotency key does not duplicate Slack posts or DB rows
  const dup = await site.ask('POST', '/api/telebey/messages', {
    body: payload,
    headers: { 'idempotency-key': idem }
  });
  assert.equal(dup.status, 200, dup.text);
  assert.equal(dup.json.duplicate, true);
  assert.equal(dup.json.item.id, first.json.item.id);
  assert.equal(slack.posts.filter((p) => p.raw.includes(first.json.item.id)).length, 1);
});

test('2 & 3. Website live chat creates dedicated Slack thread, appends follow-ups to same thread, and deduplicates', async () => {
  const start = await site.ask('POST', '/api/telebey/livechat/messages', {
    body: {
      name: 'Sami Visitor',
      email: 'sami@example.com',
      pageUrl: '/en/help',
      message: 'Hi! My HomeNet router light is blinking.',
      clientMsgId: 'sami-msg-1'
    }
  });
  assert.equal(start.status, 201, start.text);
  assert.ok(start.json.conversation.id.startsWith('chat_'));
  assert.ok(start.json.visitorToken.startsWith('vtok_'));
  assert.equal(start.json.slack.delivered, true);

  const convId = start.json.conversation.id;
  const vtok = start.json.visitorToken;

  const rootPost = slack.posts.find((p) => p.raw.includes(convId));
  assert.ok(rootPost, 'Expected root Slack post for new live chat');
  assert.equal(rootPost.channel, CHANNEL_ID);
  assert.equal(rootPost.thread_ts, undefined);
  assert.match(rootPost.raw, /Telebey Website – Live Chat/);

  // Second message in the same conversation goes into the exact same Slack thread
  const follow = await site.ask('POST', '/api/telebey/livechat/messages', {
    headers: { 'x-livechat-token': vtok },
    body: {
      conversationId: convId,
      message: 'It is a 5G indoor model in Dubai Marina.',
      clientMsgId: 'sami-msg-2'
    }
  });
  assert.equal(follow.status, 201, follow.text);
  assert.equal(follow.json.duplicate, false);
  assert.equal(follow.json.message.seq, 2);

  const threadReplies = slack.posts.filter((p) => p.thread_ts === rootPost.ts);
  assert.equal(threadReplies.length, 1);
  assert.match(threadReplies[0].raw, /5G indoor model in Dubai Marina/);

  // Duplicate clientMsgId does NOT post again to Slack
  const retry = await site.ask('POST', '/api/telebey/livechat/messages', {
    headers: { 'x-livechat-token': vtok },
    body: {
      conversationId: convId,
      message: 'It is a 5G indoor model in Dubai Marina.',
      clientMsgId: 'sami-msg-2'
    }
  });
  assert.equal(retry.status, 200);
  assert.equal(retry.json.duplicate, true);
  assert.equal(slack.posts.filter((p) => p.thread_ts === rootPost.ts).length, 1);
});

test('4 & 5. Slack thread replies push live via SSE to the exact visitor, isolate 2 visitors, and ignore bot loops', async () => {
  // Visitor A
  const vA = await site.ask('POST', '/api/telebey/livechat/messages', {
    body: { name: 'Visitor Alpha', message: 'Question from Alpha', clientMsgId: 'alpha-1' }
  });
  assert.equal(vA.status, 201);
  const convA = vA.json.conversation.id;
  const tokA = vA.json.visitorToken;
  const rootA = slack.posts.find((p) => p.raw.includes(convA));

  // Visitor B (separate conversation & separate Slack thread)
  const vB = await site.ask('POST', '/api/telebey/livechat/messages', {
    body: { name: 'Visitor Beta', message: 'Question from Beta', clientMsgId: 'beta-1' }
  });
  assert.equal(vB.status, 201);
  const convB = vB.json.conversation.id;
  const tokB = vB.json.visitorToken;
  const rootB = slack.posts.find((p) => p.raw.includes(convB));

  assert.notEqual(convA, convB);
  assert.notEqual(rootA.ts, rootB.ts);

  // Visitor A cannot access Visitor B's conversation
  const crossAccess = await site.ask('GET', `/api/telebey/livechat/conversations/${convB}`, {
    headers: { 'x-livechat-token': tokA }
  });
  assert.equal(crossAccess.status, 403);

  // Open real SSE stream for Visitor A
  const controller = new AbortController();
  const streamRes = await fetch(`${site.url}/api/telebey/livechat/conversations/${convA}/stream?token=${encodeURIComponent(tokA)}`, {
    signal: controller.signal
  });
  assert.equal(streamRes.status, 200);
  assert.match(streamRes.headers.get('content-type') || '', /text\/event-stream/);
  const reader = streamRes.body.getReader();
  const dec = new TextDecoder();
  let sseBuffer = '';

  const readUntil = async (needle) => {
    const deadline = Date.now() + 5000;
    while (!sseBuffer.includes(needle)) {
      if (Date.now() > deadline) throw new Error(`Timed out waiting for SSE: ${needle}. Got:\n${sseBuffer}`);
      const { value, done } = await reader.read();
      if (done) break;
      sseBuffer += dec.decode(value, { stream: true });
    }
  };

  await readUntil('event: ready');

  // 4a. Signed Slack Events API reply from human agent in Visitor A's thread
  const agentReplyBody = JSON.stringify({
    type: 'event_callback',
    event_id: 'EvLIVECHAT_A1',
    event: {
      type: 'message',
      channel: CHANNEL_ID,
      user: 'U0AGENT1',
      text: 'Hi Alpha! I see your line is active — please toggle Airplane mode.',
      ts: '1800009999.000200',
      thread_ts: rootA.ts
    }
  });
  const evRes = await site.ask('POST', '/api/slack/events', {
    raw: agentReplyBody,
    headers: signSlackJson(agentReplyBody)
  });
  assert.equal(evRes.status, 200, evRes.text);
  assert.equal(evRes.json.handled, true);
  assert.equal(evRes.json.conversationId, convA);

  // Visitor A receives reply immediately over SSE without refresh!
  await readUntil('toggle Airplane mode');
  assert.match(sseBuffer, /"senderRole":"agent"/);
  assert.match(sseBuffer, /"senderName":"Omar"/);

  // 4b. Duplicate event_id is ignored (re-signed with fresh timestamp so signature replay check passes and event_id dedup handles it)
  const dupEventRes = await site.ask('POST', '/api/slack/events', {
    raw: agentReplyBody,
    headers: signSlackJson(agentReplyBody, SIGNING_SECRET, Math.floor(Date.now() / 1000) + 1)
  });
  assert.equal(dupEventRes.status, 200);
  assert.equal(dupEventRes.json.duplicate, true);

  // 4c. Bot's own message in thread MUST be ignored (anti-loop!)
  const botEcho = JSON.stringify({
    type: 'event_callback',
    event_id: 'EvBOT_ECHO_1',
    event: {
      type: 'message',
      channel: CHANNEL_ID,
      user: 'U0TELEBEYBOT',
      bot_id: 'B0TELEBEY',
      text: 'Bot echoed message that must NOT loop back',
      ts: '1800009999.000300',
      thread_ts: rootA.ts
    }
  });
  const botRes = await site.ask('POST', '/api/slack/events', {
    raw: botEcho,
    headers: signSlackJson(botEcho)
  });
  assert.equal(botRes.status, 200);
  assert.equal(botRes.json.handled, false);

  // 4d. Socket Mode `events_api` reply into Visitor B's thread works too!
  const line = await until(() => slack.connections.find((c) => c.open));
  line.send({
    type: 'events_api',
    envelope_id: 'env_beta_reply_1',
    payload: {
      type: 'event_callback',
      event_id: 'EvSOCKET_B1',
      event: {
        type: 'message',
        channel: CHANNEL_ID,
        user: 'U0AGENT2',
        text: 'Hello Beta, your replacement SIM is dispatched!',
        ts: '1800009999.000400',
        thread_ts: rootB.ts
      }
    }
  });

  // Verify Visitor B gets ONLY Beta's reply, and Visitor A gets ONLY Alpha's reply (strict order, zero cross-talk!)
  await until(async () => {
    const hB = await site.ask('GET', `/api/telebey/livechat/conversations/${convB}`, { headers: { 'x-livechat-token': tokB } });
    return hB.json.messages?.length === 2;
  });

  const histA = await site.ask('GET', `/api/telebey/livechat/conversations/${convA}`, { headers: { 'x-livechat-token': tokA } });
  const histB = await site.ask('GET', `/api/telebey/livechat/conversations/${convB}`, { headers: { 'x-livechat-token': tokB } });

  assert.equal(histA.json.messages.length, 2);
  assert.equal(histA.json.messages[0].senderRole, 'visitor');
  assert.equal(histA.json.messages[1].senderRole, 'agent');
  assert.match(histA.json.messages[1].body, /toggle Airplane mode/);
  assert.doesNotMatch(JSON.stringify(histA.json.messages), /Beta|Bot echoed/);

  assert.equal(histB.json.messages.length, 2);
  assert.equal(histB.json.messages[0].senderRole, 'visitor');
  assert.equal(histB.json.messages[1].senderRole, 'agent');
  assert.equal(histB.json.messages[1].senderName, 'Nadia');
  assert.match(histB.json.messages[1].body, /replacement SIM is dispatched/);
  assert.doesNotMatch(JSON.stringify(histB.json.messages), /Alpha/);

  controller.abort();
});

test('6. Invalid, stale, and replayed Slack signatures are rejected with 401', async () => {
  const raw = JSON.stringify({ type: 'event_callback', event_id: 'EvBADSIG', event: { type: 'message' } });

  // Wrong secret
  const bad = await site.ask('POST', '/api/slack/events', {
    raw,
    headers: signSlackJson(raw, 'wrong_secret_xyz')
  });
  assert.equal(bad.status, 401);

  // Stale timestamp (> 5 min old)
  const stale = await site.ask('POST', '/api/slack/events', {
    raw,
    headers: signSlackJson(raw, SIGNING_SECRET, Math.floor(Date.now() / 1000) - 600)
  });
  assert.equal(stale.status, 401);

  // Replayed exact signature
  const headers = signSlackJson(raw);
  const okFirst = await site.ask('POST', '/api/slack/events', { raw, headers });
  assert.equal(okFirst.status, 200);
  const replay = await site.ask('POST', '/api/slack/events', { raw, headers });
  assert.equal(replay.status, 401);
});

test('7. Temporary Slack 503 outage queues message into persistent outbox instead of losing it', async () => {
  slack.fail503 = 5; // Fail all immediate attempts
  const res = await site.ask('POST', '/api/telebey/livechat/messages', {
    body: {
      name: 'Outage Visitor',
      message: 'Message sent during temporary Slack outage',
      clientMsgId: 'outage-msg-1'
    }
  });
  assert.equal(res.status, 201, res.text);
  assert.equal(res.json.slack.delivered, false);
  assert.equal(res.json.slack.queued, true);
  assert.equal(res.json.message.deliveryStatus, 'pending');

  const outboxRows = site.db().prepare('SELECT * FROM telebey_slack_outbox').all();
  assert.ok(outboxRows.length >= 1, 'Expected queued message in telebey_slack_outbox');
  slack.fail503 = 0;
});

test('8. Zero Slack tokens or secrets leak into API responses or built frontend bundle', async () => {
  // Check API response never exposes any token/secret
  const res = await site.ask('POST', '/api/telebey/livechat/messages', {
    body: { name: 'Leak Check', message: 'Check response safety', clientMsgId: 'leak-1' }
  });
  assert.equal(res.status, 201);
  assert.ok(!res.text.includes(BOT_TOKEN));
  assert.ok(!res.text.includes(APP_TOKEN));
  assert.ok(!res.text.includes(SIGNING_SECRET));

  // Scan built client bundle (if present) for any hardcoded Slack token/secret prefixes
  const clientDir = resolve(process.cwd(), 'build/client');
  const walk = (dir) => {
    const out = [];
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry);
      if (statSync(full).isDirectory()) out.push(...walk(full));
      else if (/\.(js|mjs|css|html)$/.test(entry)) out.push(full);
    }
    return out;
  };
  for (const file of walk(clientDir)) {
    const src = readFileSync(file, 'utf8');
    assert.ok(!/xox[baprs]-[A-Za-z0-9-]{10,}/.test(src), `Slack bot token found in client bundle: ${file}`);
    assert.ok(!/xapp-[0-9]-[A-Za-z0-9-]{10,}/.test(src), `Slack app token found in client bundle: ${file}`);
    assert.ok(!src.includes('SLACK_SIGNING_SECRET'), `SLACK_SIGNING_SECRET reference in client bundle: ${file}`);
    assert.ok(!src.includes('SLACK_BOT_TOKEN'), `SLACK_BOT_TOKEN reference in client bundle: ${file}`);
  }
});
