import { json, type RequestHandler } from '@sveltejs/kit';
import { alarmPlaces, lastAlarms, sendAlarm } from '$lib/server/alarm';
import { backupState } from '$lib/server/backup';
import { firewallState, refusedSince } from '$lib/server/firewall';
import { listIncidents, waitingIncidents } from '$lib/server/incidents';
import { countKinds } from '$lib/server/securityLog';
import { keyIds, keyIsBeside, publicPart, signingKey } from '$lib/server/vault';
import { diskState, logState, lookAtLog, siteVersion } from '$lib/server/watch';

const DAY = 86_400_000;

/** Everything on one page: what needs somebody now, whether every part is on, and what happened in the last day. */
async function state() {
  const since = new Date(Date.now() - DAY).toISOString();
  const [incidents, log, alarms, refused, happened, backup] = await Promise.all([listIncidents(), logState(), lastAlarms(), refusedSince(since), countKinds(since), backupState()]);
  const { sureOfAddresses, shutOut } = firewallState();
  return {
    at: new Date().toISOString(),
    since,
    incidents,
    log,
    alarms: { places: alarmPlaces(), last: alarms },
    refused,
    happened,
    firewall: { sureOfAddresses, shutOut: shutOut.length },
    backup: { lastGood: backup.lastGood, late: backup.late, key: !!backup.key, places: backup.places.length, localDb: backup.localDb },
    keys: { many: keyIds().length, newest: keyIds()[0], beside: keyIsBeside() },
    disk: diskState(),
    version: siteVersion(),
    /** Files of incidents are signed with the other half of this. */
    signsWith: publicPart(signingKey('evidence'))
  };
}
const NO_STORE = { headers: { 'cache-control': 'no-store' } };
const answer = async () => json(await state(), NO_STORE);

/** With `count` only the number for the menu, because every page of Admin asks for that. */
export const GET: RequestHandler = async ({ url }) => (url.searchParams.has('count') ? json(await waitingIncidents(), NO_STORE) : answer());

export const POST: RequestHandler = async ({ request, locals }) => {
  const { action } = (await request.json()) as { action?: string };
  if (action === 'check-log') await lookAtLog();
  else if (action === 'test') await sendAlarm({ title: `A test by ${locals.admin!.name}. Alarms arrive here.`, level: 'info' }, true);
  else return json({ error: 'We don’t know that button. Reload the page.' }, { status: 400 });
  return answer();
};
