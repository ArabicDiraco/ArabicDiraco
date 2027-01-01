import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { authenticReturnUrl, isAuthenticConfigured } from '$lib/server/authenticAuth';
import { siteUrl } from '$lib/server/authenticSession';
import { diracoWebUrl, loadCmsSite } from '$lib/server/cms';
import { countRealAndExamples } from '$lib/server/homenetStore';
import { currentSettings } from '$lib/server/settingsStore';
import { mailProblem, mailTo, sendTestMail } from '$lib/server/waitingMail';

const answers = (url: string) =>
  fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(4_000) }).then(
    (res) => res.status < 500,
    () => false
  );

/** What Admin > HomeNet > Ready to open? checks (Admin only). It says what is there and never shows a key. */
export const GET: RequestHandler = async ({ fetch: ownFetch }) => {
  const { family } = currentSettings();
  const [real, site, familyAnswers] = await Promise.all([
    countRealAndExamples(),
    loadCmsSite(ownFetch, 'en'),
    family && answers(diracoWebUrl())
  ]);
  return json(
    {
      address: siteUrl(),
      signIn: isAuthenticConfigured(),
      returnUrl: authenticReturnUrl(),
      mainServer: !!site,
      email: site?.contactEmail ?? '',
      phone: site?.contactPhone ?? '',
      office: site?.address ?? '',
      mailTo: mailTo(),
      ...real,
      family: { on: family, url: diracoWebUrl(), answers: familyAnswers }
    },
    { headers: { 'cache-control': 'no-store' } }
  );
};

/** Sends a test email to HomeNet itself (Admin only). */
export const POST: RequestHandler = async () => {
  if (!mailTo()) return json({ error: 'Fill in MAIL_HOST, MAIL_USER and MAIL_PASSWORD in .env first.' }, { status: 400 });
  try {
    await sendTestMail();
    return json({ sentTo: mailTo() });
  } catch (err) {
    return json({ error: mailProblem(err) }, { status: 502 });
  }
};
