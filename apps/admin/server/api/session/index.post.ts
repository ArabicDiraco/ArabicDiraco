import { readBody } from 'h3';

/** Signs somebody in with their password. Without the second step that opens nothing yet. */
export default defineAdminHandler(async (event) => {
  const body = (await readBody(event).catch(() => null)) as { account?: unknown; password?: unknown; stay?: unknown } | null;
  const account = typeof body?.account === 'string' ? body.account.trim() : '';
  const password = typeof body?.password === 'string' ? body.password : '';
  if (!account || !password || account.length > 200 || password.length > 1000) throw new Refusal(400, 'Type your name and your password.');
  await signIn(event, account, password, body?.stay === true);
  const session = await sessionOf(event);
  if (!session.user) throw new Refusal(503, 'Signing in didn’t work. Try again in a moment.');
  return session;
});
