import { claimDueJobs, countAutomatic, createApproval, enqueueJob, finishJob, getMessage, insertMessage, logAudit, pickUpAfterStop, tidy, updateMessage } from './db.mjs';
import { generateReply } from './ai.mjs';
import { checkRateLimit, checkSpam } from './spam.mjs';
import { escalateToSlack } from './slack.mjs';
import { call, isTestMode, platformName, sendPlatformReply } from './senders.mjs';
import { readYoutubeComments, youtubeReady } from './youtube.mjs';

const MINUTE = 60_000;
let timers = [];
let draining = false;

const atMost = (name, usual) => (/^\d+$/.test(process.env[name] || '') ? Number(process.env[name]) : usual);
export const unsureNote = (platform) => `${platformName(platform)} didn’t say whether the answer arrived. Look there first, so nobody gets it twice.`;

/** Something somebody wrote: too much or spam stays here, the rest gets in line. The same one twice counts once. */
export function ingestInboundMessage(event) {
  const rate = checkRateLimit(event.platform, event.senderId);
  const refused = !rate.allowed ? rate.reason : checkSpam({ platform: event.platform, senderId: event.senderId, text: event.text }).reason;
  const { duplicate, message } = insertMessage({ ...event, incomingText: event.text, status: refused ? 'spam_blocked' : 'queued', providerResponse: refused || '' });
  if (duplicate) return { accepted: true, duplicate: true };
  if (refused) return { accepted: false, reason: refused };
  enqueueJob(message.id);
  return { accepted: true, duplicate: false };
}

/** Holds it for a person, in Admin and in Slack. */
async function waitForPerson(id, slackChannel, note, why) {
  updateMessage(id, { status: 'pending_approval', slackChannel });
  const approval = createApproval({ messageId: id, slackChannel, note });
  logAudit('bot', 'PENDING_APPROVAL', id, why);
  await escalateToSlack(getMessage(id), slackChannel, approval);
}

/** One in line: finds out what it is about, and gives a fixed answer or lets a person decide. */
export async function processJob(job) {
  const msg = getMessage(job.messageId);
  if (msg?.status !== 'queued') return finishJob(job.id, true);
  try {
    const ai = await generateReply({ incomingText: msg.incomingText, platform: msg.platform, kind: msg.kind });
    updateMessage(msg.id, { language: ai.language, intent: ai.intent, urgent: ai.urgent, draftReply: ai.reply });

    // A brake on two programs that keep answering each other, and on everything at once.
    const dayAgo = Date.now() - 24 * 60 * MINUTE;
    const often = countAutomatic(dayAgo, msg.id) >= atMost('AUTO_REPLIES_PER_PERSON_A_DAY', 3) ? 'This person had enough automatic answers today, so somebody of the team goes on.'
      : countAutomatic(Date.now() - 60 * MINUTE) >= atMost('AUTO_REPLIES_AN_HOUR', 60) ? 'A lot of automatic answers went out this hour, so this one waits for a person.' : '';
    if (ai.requiresApproval || often) {
      await waitForPerson(msg.id, ai.slackChannel, often, `${ai.intent}/${ai.language}`);
      return finishJob(job.id, true);
    }

    updateMessage(msg.id, { status: 'sending', auto: true, finalReply: ai.automaticReply });
    const sent = await sendPlatformReply(msg, ai.automaticReply);
    if (sent.ok) {
      updateMessage(msg.id, { status: sent.testMode ? 'test_logged' : 'sent', providerResponse: sent.detail });
      finishJob(job.id, true);
      if (ai.intent === 'support') await escalateToSlack(getMessage(msg.id), 'customer-support', null);
      return;
    }
    updateMessage(msg.id, { status: 'queued', auto: false, finalReply: '', providerResponse: sent.detail });
    if (sent.again && job.attempts < job.maxAttempts) return finishJob(job.id, false, sent.detail, MINUTE * 4 ** (job.attempts - 1));
    await waitForPerson(msg.id, ai.slackChannel, sent.unsure ? unsureNote(msg.platform) : sent.detail, 'The automatic answer didn’t go out');
    finishJob(job.id, true);
  } catch (err) {
    console.error('[telebey-social] job', err instanceof Error ? err.message : err);
    finishJob(job.id, false, err instanceof Error ? err.message : String(err), 1000 * 4 ** (job.attempts - 1));
    if (job.attempts >= job.maxAttempts) updateMessage(msg.id, { status: 'failed', providerResponse: 'Something went wrong here. Look in the log of the server.' });
  }
}

/** Everything that is due now. One slow platform doesn't hold up the others. */
export async function drainQueueNow() {
  if (draining) return 0;
  draining = true;
  try {
    const due = claimDueJobs(20);
    await Promise.all(due.map(processJob));
    return due.length;
  } finally {
    draining = false;
  }
}

let seenUntil = new Date().toISOString();
/** YouTube doesn't tell about new comments, so this looks. Twice the same comment counts once. */
export async function lookAtYoutube() {
  if (!youtubeReady()) return 0;
  const { ok, events, detail } = await readYoutubeComments(call, seenUntil);
  if (!ok) {
    console.warn('[telebey-social] youtube', detail);
    return 0;
  }
  for (const event of events) {
    ingestInboundMessage(event);
    if (event.at > seenUntil) seenUntil = event.at;
  }
  return events.length;
}

const every = (ms, work) => {
  const timer = setInterval(() => void Promise.resolve().then(work).catch((err) => console.error('[telebey-social]', err instanceof Error ? err.message : err)), ms);
  timer.unref?.();
  timers.push(timer);
};
export function startQueueWorker(intervalMs = 500) {
  if (timers.length) return;
  const unsure = pickUpAfterStop('The chatbot stopped while this was going out. Look there whether it arrived, so nobody gets it twice.');
  if (unsure) console.warn(`[telebey-social] ${unsure} answers were on their way when the server stopped. They wait for a person now.`);
  tidy();
  every(intervalMs, drainQueueNow);
  every(24 * 60 * MINUTE, tidy);
  every(Math.max(1, atMost('YOUTUBE_LOOK_MINUTES', 5)) * MINUTE, lookAtYoutube);
  if (isTestMode()) console.log('[telebey-social] TEST_MODE is on: nothing goes to a platform or to Slack.');
}

export function stopQueueWorker() {
  timers.forEach(clearInterval);
  timers = [];
}
