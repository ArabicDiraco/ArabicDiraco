#!/usr/bin/env node
/**
 * Private-channel Slack connectivity smoke test for Telebey.
 *
 * Uses ONLY backend environment variables:
 *   - SLACK_BOT_TOKEN_CENTRAL_AI (or SLACK_BOT_TOKEN)
 *   - SLACK_CHANNEL_TEST (private channel ID, e.g. C0123456789)
 *
 * Never prints, logs, or writes token values.
 */

const token = (process.env.SLACK_BOT_TOKEN_CENTRAL_AI || process.env.SLACK_BOT_TOKEN || '').trim();
const channel = (process.argv[2] || process.env.SLACK_CHANNEL_TEST || '').trim();

if (!token) {
  console.error('[telebey-slack-test] Missing SLACK_BOT_TOKEN_CENTRAL_AI or SLACK_BOT_TOKEN in environment.');
  console.error('Export your bot token in your shell or .env (never commit it) and re-run.');
  process.exit(1);
}

if (!channel) {
  console.error('[telebey-slack-test] Missing SLACK_CHANNEL_TEST (private channel ID).');
  console.error('Usage: SLACK_BOT_TOKEN=... SLACK_CHANNEL_TEST=C0123456789 node apps/telebey/scripts/test-slack.mjs');
  process.exit(1);
}

async function slack(method, body) {
  const res = await fetch(`https://slack.com/api/${method}`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json; charset=utf-8'
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(10_000)
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(`${method} failed: ${data.error || `HTTP ${res.status}`}`);
  }
  return data;
}

try {
  const auth = await slack('auth.test');
  console.log(`[telebey-slack-test] Authenticated workspace="${auth.team}" bot="${auth.user}"`);

  const now = new Date().toISOString();
  const posted = await slack('chat.postMessage', {
    channel,
    text: `Telebey Central AI private channel test OK (${now}). Backend-only token verified.`,
    blocks: [
      { type: 'header', text: { type: 'plain_text', text: 'Telebey Slack Private Channel Test' } },
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: `Connected from *telebey.com* backend at \`${now}\`.\nWorkspace: *${auth.team}* · Bot: *${auth.user}*\nFinance guardrail active: bots never pay, refund, or sign contracts alone.`
        }
      }
    ]
  });

  console.log(`[telebey-slack-test] Test message delivered to private channel ${channel} (ts=${posted.ts})`);
} catch (err) {
  console.error(`[telebey-slack-test] Error: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}
