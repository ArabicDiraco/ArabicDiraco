/**
 * YouTube tells nobody about new comments, so the chatbot looks for them itself every few minutes, through the official Data API.
 * One look costs 1 of the 10,000 points a day that every project gets for free.
 */

const setting = (name) => (process.env[name] || '').trim();
let token = { value: '', until: 0 };

/** The key to write with lasts an hour. This gets a new one in time. */
export async function youtubeToken(call) {
  if (token.until > Date.now()) return { ok: true, token: token.value };
  const res = await call('youtube', 'https://oauth2.googleapis.com/token', {
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: setting('YOUTUBE_CLIENT_ID'), client_secret: setting('YOUTUBE_CLIENT_SECRET'), refresh_token: setting('YOUTUBE_REFRESH_TOKEN'), grant_type: 'refresh_token' }).toString()
  });
  if (!res.ok || !res.data?.access_token) return { ok: false, again: Boolean(res.again || res.unsure), detail: res.ok ? 'Google gave no key to write with.' : res.detail };
  token = { value: String(res.data.access_token), until: Date.now() + (Number(res.data.expires_in) || 3600) * 1000 - 60_000 };
  return { ok: true, token: token.value };
}
export function forgetYoutubeToken() {
  token = { value: '', until: 0 };
}

export const youtubeReady = () => Boolean(setting('YOUTUBE_CHANNEL_ID') && setting('YOUTUBE_API_KEY'));

/** New comments under videos of the channel, from after `since`. */
export async function readYoutubeComments(call, since) {
  const query = new URLSearchParams({ part: 'snippet', allThreadsRelatedToChannelId: setting('YOUTUBE_CHANNEL_ID'), order: 'time', maxResults: '50', textFormat: 'plainText' });
  const res = await call('youtube', `https://www.googleapis.com/youtube/v3/commentThreads?${query}`, { method: 'GET', headers: { 'x-goog-api-key': setting('YOUTUBE_API_KEY') } });
  if (!res.ok) return { ok: false, detail: res.detail, events: [] };
  const events = [];
  for (const item of Array.isArray(res.data?.items) ? res.data.items : []) {
    const top = item?.snippet?.topLevelComment;
    const s = top?.snippet;
    const writer = String(s?.authorChannelId?.value || '');
    if (!top?.id || !s?.textDisplay || writer === setting('YOUTUBE_CHANNEL_ID') || String(s.publishedAt || '') <= since) continue;
    events.push({ platform: 'youtube', kind: 'comment', externalId: String(top.id), senderId: writer || String(s.authorDisplayName || ''), senderHandle: String(s.authorDisplayName || writer), threadId: String(top.id), text: String(s.textDisplay), at: String(s.publishedAt) });
  }
  return { ok: true, events: events.reverse() };
}
