import type { RequestEvent } from '@sveltejs/kit';
import { sendReport } from './accountStore';
import { problem, reply } from './appMember';
import { TOO_MANY, tooMany } from './limits';
import { optionalProfile } from './session';

/**
 * `{about: 'home' | 'member' | 'chat', id, reason, note}`: shown in Admin with the viewing requests. Visitors without
 * an account can report a home too.
 */
export async function answerReport(event: RequestEvent): Promise<Response> {
  const { locals, request } = event;
  if (tooMany(event, 'report', 10, 10)) return problem(locals, TOO_MANY, 429);
  const me = await optionalProfile(locals);
  const input = await request.json().catch(() => null);
  const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  const done = await sendReport(me, locals.user?.email ?? '', {
    about: text(input?.about, 10),
    id: text(input?.id, 80),
    reason: text(input?.reason, 80),
    note: text(input?.note, 1000)
  });
  return done ? reply({ ok: true }, 201) : problem(locals, 'This could not be found. It may be removed already.', 404);
}
