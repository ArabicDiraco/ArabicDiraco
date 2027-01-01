import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { answerCommand } from '$lib/server/slack/actions';
import { fromSlack } from '$lib/server/slack/verify';

/** Slack `/telebey` slash command HTTP endpoint (verified with SLACK_SIGNING_SECRET). */
export const POST: RequestHandler = async (event) => {
  const body = await fromSlack(event);
  if (body instanceof Response) return body;
  const form = new URLSearchParams(body);
  return json(await answerCommand({
    command: form.get('command') ?? '/telebey',
    text: form.get('text') ?? '',
    userId: form.get('user_id') ?? '',
    userName: form.get('user_name') ?? '',
    channelId: form.get('channel_id') ?? ''
  }, form.get('response_url') ?? ''));
};
