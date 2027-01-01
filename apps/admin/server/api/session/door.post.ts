import { readBody } from 'h3';

/** The second step: a passkey, a code, or setting one up. See SecondStep.vue. */
export default defineAdminHandler(async (event) => {
  const body = (await readBody(event).catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body.action !== 'string' || body.action === 'leave') throw new Refusal(400, 'We don’t know that button. Reload the page.');
  return useDoor(event, body);
});
