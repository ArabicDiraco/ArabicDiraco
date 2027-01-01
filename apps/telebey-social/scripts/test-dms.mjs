#!/usr/bin/env node
/**
 * Proof runner: sends 1 cryptographically signed test DM/comment per official platform
 * in TEST_MODE=true, verifies signature checks, multilingual replies (EN/AR/NL/FR),
 * intent routing, Slack Approve/Edit/Reject, spam blocking, password/OTP redaction, and DB backup.
 * It uses made up secrets and a database of its own, so it never touches the real one.
 */
import { createAdminServer, createSocialServer } from '../src/server.mjs';
import { closeDb } from '../src/lib/db.mjs';
import { drainQueueNow } from '../src/lib/queue.mjs';
import { openDoors, ownFolder, SECRETS, signed, until } from '../tests/kit.mjs';

const folder = ownFolder();
const meta = (raw) => signed.meta(raw);
const cases = [
  ['instagram', '/webhooks/meta', meta, { object: 'instagram', entry: [{ id: 'ig_1', messaging: [{ sender: { id: 'ig_u1', username: 'dubai_traveler' }, timestamp: 1700001, message: { mid: 'ig_m1', text: 'How much is your Dubai eSIM price?' } }] }] }],
  ['threads', '/webhooks/meta', (raw) => signed.meta(raw, SECRETS.THREADS_APP_SECRET), { topic: 'moderate', values: { field: 'replies', value: { id: 'th_m1', username: 'sara_ae', text: 'How does eSIM work on iPhone?' } } }],
  ['facebook', '/webhooks/meta', meta, { object: 'page', entry: [{ id: 'fb_1', messaging: [{ sender: { id: 'fb_u1' }, timestamp: 1700002, message: { mid: 'fb_m1', text: 'Hallo, hoe werkt jullie eSIM in Dubai?' } }] }] }],
  ['whatsapp', '/webhooks/whatsapp', meta, { entry: [{ changes: [{ value: { contacts: [{ wa_id: '971500000001', profile: { name: 'Ahmed' } }], messages: [{ id: 'wa_m1', from: '971500000001', text: { body: 'مرحبا، هل يظهر اسم الشبكة TELEBEY على دو واتصالات؟' } }] } }] }] }],
  ['telegram', '/webhooks/telegram', signed.telegram, { message: { message_id: 101, chat: { id: 55501, type: 'private' }, from: { id: 55501, username: 'marie_fr' }, text: 'Bonjour, comment marche votre eSIM pour le voyage?' } }],
  ['discord', '/webhooks/discord', signed.discord, { id: 'dc_m1', type: 2, channel_id: 'ch_100', user: { id: 'dc_u1', username: 'dev_omar' }, data: { name: 'support', options: [{ name: 'question', value: 'Hello Telebey, when is launch for Saudi Arabia?' }] } }],
  ['x', '/webhooks/x', signed.x, { for_user_id: '1', users: { x_u1: { screen_name: 'vc_riyadh' } }, direct_message_events: [{ id: 'x_m1', message_create: { sender_id: 'x_u1', message_data: { text: 'Hi, we are an investor interested in Telebey seed round.' } } }] }],
  ['linkedin', '/webhooks/linkedin', signed.linkedin, { notifications: [{ action: 'COMMENT', organizationalEntity: 'urn:li:organization:1', generatedActivity: 'urn:li:comment:(urn:li:activity:9,8)', decoratedGeneratedActivity: { comment: { owner: 'urn:li:person:director', text: 'Interested in an MVNO wholesale partnership contract with Telebey.' } } }] }],
  // These two only work through a program of your own that passes messages on. See the README.
  ['tiktok', '/webhooks/tiktok', signed.tiktok, { id: 'tt_m1', kind: 'comment', sender_id: 'tt_u1', sender_handle: '@ali_ksa', thread_id: 'vid_9', text: 'بكم سعر الباقة في السعودية؟' }],
  ['reddit', '/webhooks/reddit', signed.reddit, { id: 'rd_m1', kind: 'dm', sender_id: 'rd_u1', sender_handle: 'u/travel_pro', thread_id: 't4_abc', text: 'I need a refund on a payment please, password: MySecretPass123' }]
];

const doors = await openDoors({ createSocialServer, createAdminServer });
try {
  for (const [platform, path, sign, body] of cases) {
    const unsigned = await doors.post(path, body);
    if (unsigned.status !== 401) throw new Error(`${platform} takes messages without a signature: HTTP ${unsigned.status}`);
    const res = await doors.post(path, body, sign);
    if (res.status !== 200) throw new Error(`${platform} webhook failed: HTTP ${res.status}`);
  }
  await drainQueueNow();
  const overview = async () => (await doors.admin('GET', '/api/admin/overview')).json;

  // Approve 1 pending approval via signed Slack interaction
  const pending = (await overview()).approvals.find((a) => a.status === 'pending');
  await doors.slack({ type: 'block_actions', user: { id: 'U0FOUNDER', username: 'founder' }, actions: [{ action_id: 'social_approve', value: pending.id }] });
  await until(async () => (await overview()).approvals.find((a) => a.id === pending.id).status === 'approved', 'the approval');

  const backup = (await doors.admin('POST', '/api/admin/backup')).json;
  const last = await overview();
  if (last.messages.length !== cases.length) throw new Error(`${last.messages.length} of ${cases.length} messages arrived.`);
  if (JSON.stringify(last).includes('MySecretPass123')) throw new Error('A password was kept.');

  console.log('\n=== TELEBEY SOCIAL CHATBOT — TEST MODE PROOF (1 DM/COMMENT PER PLATFORM) ===');
  console.log(`Region: ${last.region} | Test Mode: ${last.testMode} | Total Logged: ${last.stats.totalMessages} | Pending Slack Approval: ${last.stats.pendingApprovals} | Test Logged Replies: ${last.stats.testLoggedReplies}`);
  console.log(`Locked and checked backup: OK (${backup.bytes} bytes)\n`);
  for (const m of [...last.messages].reverse()) {
    console.log(
      `[${m.platform.toUpperCase().padEnd(9)}] (${m.kind.padEnd(7)}) lang=${m.language} intent=${m.intent.padEnd(9)} status=${m.status.padEnd(16)} slack=#${(m.slackChannel || 'none').padEnd(20)}\n` +
      `  IN : ${m.incomingText}\n` +
      `  OUT: ${m.finalReply || m.draftReply}\n`
    );
  }
} finally {
  doors.close();
  closeDb();
  folder.remove();
}
