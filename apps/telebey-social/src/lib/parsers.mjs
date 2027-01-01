import { loadAccountsConfig } from './ai.mjs';

/**
 * What the platforms send, each in its own shape, turned into:
 * { platform, kind: 'dm' | 'comment', externalId, senderId, senderHandle, threadId, text }
 *
 * What Telebey writes there itself comes in too. That is left out, or the chatbot would answer itself for ever.
 */

const list = (value) => (Array.isArray(value) ? value.filter((v) => v && typeof v === 'object') : []);
const text = (value) => (typeof value === 'string' ? value : typeof value === 'number' ? String(value) : '');
const name = (handle) => text(handle).toLowerCase().replace(/^@/, '');

function isOurs(platform, id, handle, ...ownIds) {
  if (text(id) && ownIds.map(text).filter(Boolean).includes(text(id))) return true;
  const account = loadAccountsConfig().accounts.find((a) => a.platform === platform);
  return name(handle) !== '' && [account?.handle, account?.fallbackHandle].map(name).includes(name(handle));
}

export function parseMetaWebhook(body) {
  const object = text(body?.object).toLowerCase();
  const out = [];
  const add = (event) => event.externalId && event.text && out.push(event);

  // Threads has a shape of its own: one thing at a time, under `values`.
  for (const change of list([body?.values].flat())) {
    const v = change.value;
    if (change.field !== 'replies' || !v || isOurs('threads', v.from?.id, v.username, process.env.THREADS_USER_ID)) continue;
    add({ platform: 'threads', kind: 'comment', externalId: text(v.id), senderId: text(v.from?.id) || text(v.username), senderHandle: text(v.username), threadId: text(v.id), text: text(v.text) });
  }

  for (const entry of list(body?.entry)) {
    const platform = object === 'instagram' ? 'instagram' : 'facebook';
    const own = [entry?.id, platform === 'instagram' ? process.env.INSTAGRAM_BUSINESS_ACCOUNT_ID : process.env.FACEBOOK_PAGE_ID];
    for (const ev of list(entry?.messaging)) {
      if (ev?.message?.is_echo || isOurs(platform, ev?.sender?.id, ev?.sender?.username, ...own)) continue;
      add({ platform, kind: 'dm', externalId: text(ev?.message?.mid), senderId: text(ev?.sender?.id), senderHandle: text(ev?.sender?.username) || text(ev?.sender?.id), threadId: text(ev?.sender?.id), text: text(ev?.message?.text) });
    }
    for (const change of list(entry?.changes)) {
      const v = change?.value || {};
      if (isOurs(platform, v.from?.id, v.from?.username, ...own)) continue;
      const from = { senderId: text(v.from?.id), senderHandle: text(v.from?.username) || text(v.from?.name) || text(v.from?.id) };
      if (platform === 'instagram' && change.field === 'comments') {
        // Instagram only takes an answer under the first comment, not under an answer to it.
        add({ platform, kind: 'comment', externalId: text(v.id), ...from, threadId: text(v.parent_id) || text(v.id), text: text(v.text) });
      } else if (platform === 'facebook' && change.field === 'feed' && v.item === 'comment' && (v.verb || 'add') === 'add') {
        add({ platform, kind: 'comment', externalId: text(v.comment_id), ...from, threadId: text(v.comment_id), text: text(v.message) });
      }
    }
  }
  return out;
}

export function parseWhatsAppWebhook(body) {
  const out = [];
  for (const change of list(body?.entry).flatMap((entry) => list(entry?.changes))) {
    const contacts = list(change?.value?.contacts);
    for (const m of list(change?.value?.messages)) {
      // Who chose a user name has no phone number here, only an id for Telebey alone.
      const id = text(m?.from) || text(m?.from_user_id) || text(m?.user_id) || (contacts.length === 1 ? text(contacts[0].user_id) : '');
      const contact = contacts.find((c) => c?.wa_id === id || c?.user_id === id) || (contacts.length === 1 ? contacts[0] : null);
      const words = text(m?.text?.body) || text(m?.button?.text) || text(m?.interactive?.button_reply?.title) || text(m?.interactive?.list_reply?.title);
      if (!id || !m?.id || !words) continue;
      out.push({ platform: 'whatsapp', kind: 'dm', externalId: text(m.id), senderId: id, senderHandle: text(contact?.profile?.name) || id, threadId: id, text: words });
    }
  }
  return out;
}

/** Channels aren't here: only Telebey writes in those. */
export function parseTelegramWebhook(body) {
  const msg = body?.message;
  if (!text(msg?.text) || !msg.from || msg.from.is_bot || msg.sender_chat || !msg.chat?.id) return [];
  return [
    {
      platform: 'telegram',
      kind: msg.chat.type === 'private' ? 'dm' : 'comment',
      externalId: `${msg.chat.id}:${msg.message_id}`,
      senderId: text(msg.from.id),
      senderHandle: msg.from.username ? `@${msg.from.username}` : text(msg.from.first_name) || text(msg.from.id),
      threadId: text(msg.chat.id),
      text: msg.text
    }
  ];
}

/** A command such as /support with a question behind it. */
export function parseDiscordInteraction(body) {
  const user = body?.member?.user || body?.user || {};
  const words = list(body?.data?.options).map((o) => text(o?.value)).filter(Boolean).join(' ') || text(body?.content);
  if (user.bot || !text(user.id) || !words || !body?.id) return [];
  return [
    {
      platform: 'discord',
      kind: body.guild_id ? 'comment' : 'dm',
      externalId: text(body.id),
      senderId: text(user.id),
      senderHandle: text(user.username) || text(user.id),
      threadId: text(body.channel_id) || text(user.id),
      text: words
    }
  ];
}

export function parseXWebhook(body) {
  const own = text(body?.for_user_id);
  const out = [];
  for (const ev of list(body?.direct_message_events)) {
    const senderId = text(ev?.message_create?.sender_id);
    const handle = text(body?.users?.[senderId]?.screen_name);
    const words = text(ev?.message_create?.message_data?.text);
    if (!ev?.id || !senderId || !words || isOurs('x', senderId, handle, own)) continue;
    out.push({ platform: 'x', kind: 'dm', externalId: text(ev.id), senderId, senderHandle: handle ? `@${handle}` : senderId, threadId: senderId, text: words });
  }
  for (const tw of list(body?.tweet_create_events)) {
    const id = text(tw?.id_str) || text(tw?.id);
    const senderId = text(tw?.user?.id_str) || text(tw?.user?.id);
    const words = text(tw?.extended_tweet?.full_text) || text(tw?.text);
    if (!id || !senderId || !words || tw.retweeted_status || isOurs('x', senderId, tw.user?.screen_name, own)) continue;
    out.push({ platform: 'x', kind: 'comment', externalId: id, senderId, senderHandle: tw.user?.screen_name ? `@${tw.user.screen_name}` : senderId, threadId: id, text: words });
  }
  return out;
}

/** Comments under posts of the page, as LinkedIn tells about them. Likes, shares and what the page itself writes are left out. */
export function parseLinkedInWebhook(body) {
  const page = text(process.env.LINKEDIN_ORGANIZATION_URN).trim();
  const out = [];
  for (const n of list(body?.notifications)) {
    const comment = n?.decoratedGeneratedActivity?.comment;
    if (n?.action !== 'COMMENT' || !text(comment?.text) || !text(n.generatedActivity)) continue;
    if (page && (comment.owner === page || (n.organizationalEntity && n.organizationalEntity !== page))) continue;
    out.push({ platform: 'linkedin', kind: 'comment', externalId: text(n.generatedActivity), senderId: text(comment.owner), senderHandle: text(comment.owner), threadId: text(n.generatedActivity), text: comment.text });
  }
  return out;
}

/** For a program of your own that passes on what it reads: { id, kind, sender_id, sender_handle, thread_id, text }, or { events: [...] }. */
export function parseOfficialSocialWebhook(platform, body) {
  const out = [];
  for (const ev of list(Array.isArray(body?.events) ? body.events.slice(0, 50) : [body])) {
    if (!text(ev.id) || !text(ev.sender_id) || !text(ev.text) || isOurs(platform, ev.sender_id, ev.sender_handle)) continue;
    out.push({ platform, kind: ev.kind === 'dm' ? 'dm' : 'comment', externalId: text(ev.id), senderId: text(ev.sender_id), senderHandle: text(ev.sender_handle) || text(ev.sender_id), threadId: text(ev.thread_id) || text(ev.id), text: text(ev.text) });
  }
  return out;
}
